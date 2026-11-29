import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendRoot = dirname(fileURLToPath(import.meta.url));
const srcRoot = resolve(frontendRoot, "src");

function resolveWithTsExtensions(basePath) {
  for (const candidate of [basePath, `${basePath}.ts`, `${basePath}.tsx`, resolve(basePath, "index.ts")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = resolve(srcRoot, specifier.slice(2));
      const found = resolveWithTsExtensions(target);
      if (found) return { url: found, shortCircuit: true };
    } else if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:") &&
      !context.parentURL.includes("/node_modules/")
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolve(parentDir, specifier);
      const found = resolveWithTsExtensions(target);
      if (found) return { url: found, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
