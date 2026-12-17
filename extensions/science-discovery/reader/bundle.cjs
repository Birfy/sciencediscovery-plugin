// The sandboxed reader accepts classic scripts and does not allow eval or
// network fetch. Emit self-registering chunks, all below the WebUI file limit.
const path = require("node:path");
const fs = require("node:fs");
const webpack = require("webpack");
const esbuild = require(process.env.ESBUILD);
const output = path.resolve("dist");
const assets = process.argv[2];
webpack({
  mode: "production",
  devtool: false,
  entry: "./src/Molstar.tsx",
  output: {
    path: output, filename: "[name].js", chunkFilename: "[id].js", publicPath: "",
    library: {type:"window", name:"SDMolstar"}, uniqueName: "sd_mol"
  },
  resolve: {extensionAlias:{".js":[".js",".ts",".tsx"]}, extensions:[".tsx",".ts",".js"]},
  module: {rules: [{test: /\.tsx?$/, use: path.resolve(__dirname,"sd-loader.cjs")}]},
  optimization: {
    minimize: false,
    splitChunks: {
      chunks:"all", maxSize:1350000, minSize:10000, maxInitialRequests:60,
      cacheGroups: {
        default:false, defaultVendors:false,
        lib:{test:/node_modules/, chunks:"all", enforce:true, maxSize:1350000}
      }
    }
  },
  performance: false
}, (error, stats) => {
  if (error || stats.hasErrors()) throw error || Error(stats.toString({all:false, errors:true}));
  const files = stats.compilation.entrypoints.get("main").getFiles();
  if (files.length !== stats.compilation.assetsInfo.size || files.at(-1) !== "main.js")
    throw Error("Unexpected dynamic asset in the offline reader");
  const parts = [""];
  for (const file of files) {
    const text = esbuild.transformSync(fs.readFileSync(path.join(output,file),"utf8"), {
      minify:true, target:"es2022", legalComments:"inline"
    }).code + ";\n";
    if (Buffer.byteLength(text) > 1024*1024) throw Error("Oversized module: " + file);
    if (Buffer.byteLength(parts.at(-1) + text) > 1024*1024) parts.push("");
    parts[parts.length-1] += text;
  }
  for (const file of fs.readdirSync(assets)) {
    if (/^molstar-\d+\.js$/.test(file)) fs.unlinkSync(path.join(assets,file));
  }
  parts.forEach((text, i) => fs.writeFileSync(
    path.join(assets, "molstar-"+String(i).padStart(2,"0")+".js"), text
  ));
});
