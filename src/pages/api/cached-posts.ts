import type { APIRoute } from "astro";
import { getEmDashCollection } from "emdash";
import Redis from "ioredis";

export const prerender = false;

const CACHE_KEY = "emdash:published-post-slugs:v1";
const CACHE_TTL_SECONDS = 60;

const redisUrl = process.env.REDIS_URL;
const redis = redisUrl
  ? new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 1_000,
      commandTimeout: 1_000,
      maxRetriesPerRequest: 1,
    })
  : undefined;

redis?.on("error", (error) => {
  console.warn("Redis connection error:", error.message);
});

function postsResponse(slugs: string[], cacheStatus: string) {
  return Response.json(
    { slugs },
    { headers: { "X-Cache-Status": cacheStatus, "Cache-Control": "no-store" } },
  );
}

export const GET: APIRoute = async () => {
  let canWriteCache = false;

  if (redis) {
    try {
      const cached = await redis.get(CACHE_KEY);
      if (cached !== null) {
        return postsResponse(JSON.parse(cached), "HIT");
      }
      canWriteCache = true;
    } catch (error) {
      console.warn("Could not read the post cache:", error);
    }
  }

  const { entries, error } = await getEmDashCollection("posts", {
    status: "published",
    orderBy: { published_at: "desc" },
    limit: 10,
  });

  if (error) {
    console.error("Could not load published posts:", error);
    return Response.json({ error: "Could not load published posts" }, { status: 500 });
  }

  const slugs = entries.map((post) => post.id);

  if (redis && canWriteCache) {
    try {
      await redis.set(CACHE_KEY, JSON.stringify(slugs), "EX", CACHE_TTL_SECONDS);
      return postsResponse(slugs, "MISS");
    } catch (error) {
      console.warn("Could not write the post cache:", error);
    }
  }

  return postsResponse(slugs, "BYPASS");
};
