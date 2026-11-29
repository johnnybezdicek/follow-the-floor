/** Static export: the whole app is plain files, so Vercel serves it from its CDN
 *  with no server code. The data pipeline writes JSON into public/data. */
const nextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
};
export default nextConfig;
