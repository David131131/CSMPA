const assets = import.meta.glob("./assets/singapore/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

export const art = (id) => assets["./assets/singapore/" + id + ".webp"];
