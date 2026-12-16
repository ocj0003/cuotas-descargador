// Amplía app.json. Solo cambia algo al publicar la web en GitHub Pages:
// allí la app vive en /cuotas-descargador y el workflow pone EXPO_BASE_URL.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
