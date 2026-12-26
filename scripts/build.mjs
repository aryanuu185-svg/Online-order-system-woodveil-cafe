import { readFileSync } from "node:fs";

const required = ["public/index.html", "public/app.js", "public/menu.json", "public/styles.css", "functions/api.mjs"];
for (const file of required) readFileSync(file);
console.log("Woodveil build assets verified");
