const esbuild = require(process.env.ESBUILD);
module.exports = function transform(text) {
  return esbuild.transformSync(text, {
    loader: "tsx", jsx: "automatic", target: "es2022",
    define: {localStorage: "undefined", "import.meta.env.DEV": "false"}
  }).code;
};
