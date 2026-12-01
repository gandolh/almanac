import preset from "./vendor/house-style/knip.json" with { type: "json" };

export default {
  ...preset,
  workspaces: {
    ".": { entry: ["docs/images/*.mjs"] },
    web: {
      ignoreDependencies: ["@vite-pwa/assets-generator"],
    },
  },
};
