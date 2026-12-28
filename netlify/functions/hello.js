export default async (req) => {
  const url = new URL(req.url);
  const name = url.searchParams.get("name") || "friend";

  return Response.json({
    message: `Hi ${name}, Pawdit is alive! 🐾`,
    time: new Date().toISOString(),
  });
};