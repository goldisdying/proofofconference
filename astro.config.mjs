import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.proofofconference.com",
  output: "static",
  trailingSlash: "ignore",
  build: {
    format: "directory",
    inlineStylesheets: "auto",
  },
  compressHTML: true,
});
