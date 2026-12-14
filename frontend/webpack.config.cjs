const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = (_env, argv) => {
  const isProd = argv?.mode === "production";
  return {
    entry: path.resolve(__dirname, "src/main.jsx"),
    output: {
      path: path.resolve(__dirname, "dist"),
      filename: "assets/bundle.[contenthash:8].js",
      publicPath: "/",
      clean: true,
    },
    resolve: {
      extensions: [".js", ".jsx"],
    },
    module: {
      rules: [
        {
          test: /\.(js|jsx)$/,
          exclude: /node_modules/,
          use: {
            loader: "babel-loader",
            options: {
              presets: [
                "@babel/preset-env",
                [
                  "@babel/preset-react",
                  { runtime: "automatic", development: !isProd },
                ],
              ],
            },
          },
        },
        {
          test: /\.css$/,
          use: ["style-loader", "css-loader", "postcss-loader"],
        },
      ],
    },
    plugins: [
      new HtmlWebpackPlugin({
        template: path.resolve(__dirname, "public_index.html"),
      }),
    ],
    devServer: {
      port: 5173,
      host: "0.0.0.0",
      hot: true,
      historyApiFallback: true,
      proxy: [
        {
          context: ["/api", "/media", "/demo_media"],
          target: "http://127.0.0.1:8000",
          changeOrigin: true,
        },
      ],
    },
  };
};
