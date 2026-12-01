import { houseStyle } from "./vendor/house-style/eslint.config.js";

export default [
  ...houseStyle({
    root: import.meta.dirname,
    web: "web/src",
    tailwind: { css: "web/src/styles/index.css", order: true },
    server: "server/src",
    scripts: ["scripts", "docs/images"],
    console: ["server/src/server.ts", "server/src/seed.ts", "server/src/vapid-keys.ts"],
    ignores: ["data/**"],
    playwright: ["web/e2e/**/*.ts"],
    assertFunctionNames: ["expect", "expectTypeOf", "expectError"],
  }),
  {
    files: ["web/public/sw.js"],
    languageOptions: { sourceType: "script", globals: { self: "readonly", URL: "readonly" } },
  },
];
