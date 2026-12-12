// cf deploy dist uploads the prebuilt site. Only the apex belongs to this Worker.
export default {
  worker: {
    name: "seungil-kim",
    compatibilityDate: "2026-12-08",
    workersDev: true,
    triggers: [{ type: "fetch", pattern: "seungil.kim/*", zone: "seungil.kim" }],
  },
};
