import tailwind from "@tailwindcss/vite";
import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/wasm", {
  recursive: true,
  filter: (path) => !path.includes("mask_tracker"),
});
export default { plugins: [tailwind()] };
