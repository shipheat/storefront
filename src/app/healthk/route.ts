export function GET(_req: Request) {
  // respond with health check status
  return Response.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
      build: process.env.BUILD_VERSION,
    },
    { status: 200 }
  )
}
