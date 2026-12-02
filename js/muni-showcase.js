document.addEventListener("DOMContentLoaded", async () => {
  const grid = document.getElementById("muni-list");
  if (!grid) return;

  try {
    const response = await fetch("./data/muni-sangh.json");
    if (!response.ok) throw new Error("Unable to load current Muni Shri list");
    const people = await response.json();
    if (!Array.isArray(people)) throw new Error("muni-sangh.json must contain an array");

    grid.replaceChildren();
    for (const person of people) {
      const card = document.createElement("article");
      card.className = "muni-card";
      const image = document.createElement("img");
      image.src = person.image;
      image.alt = person.alt || person.name;
      image.loading = "lazy";
      image.decoding = "async";
      const name = document.createElement("h3");
      name.textContent = person.name;
      card.append(image, name);
      grid.append(card);
    }
  } catch (error) {
    grid.textContent = "मुनि संघ की जानकारी अभी उपलब्ध नहीं है।";
    console.error(error);
  }
});
