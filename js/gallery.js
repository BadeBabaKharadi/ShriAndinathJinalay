import { filterGalleryRecords, sortGalleryRecords } from "./gallery-filter.mjs";

// ==========================================================
// GALLERY
// Gallery JSON is the ONLY source of gallery information.
// No dependency on Shravak Shresthi / daily-data.js.
// ==========================================================

document.addEventListener("DOMContentLoaded", async () => {

    console.log("================================");
    console.log("GALLERY STARTED");
    console.log("================================");


    // ======================================================
    // ELEMENTS
    // ======================================================

    const grid =
        document.getElementById("gallery-grid");

    const emptyState = document.getElementById("gallery-empty");

    const loader =
        document.getElementById("gallery-loader");

    const endMessage =
        document.getElementById("gallery-end");

    const sentinel =
        document.getElementById("gallery-sentinel");
    const yearFilter = document.getElementById("gallery-filter-year");
    const monthFilter = document.getElementById("gallery-filter-month");
    const dateFilter = document.getElementById("gallery-filter-date");
    const sortControl = document.getElementById("gallery-sort");
    const filterToggle = document.getElementById("gallery-filter-toggle");
    const filterPanel = document.getElementById("gallery-filter-panel");
    const filterClear = document.getElementById("gallery-filter-clear");
    const filterCount = document.getElementById("gallery-active-filter-count");


    if (!grid) {

        console.error(
            "Gallery Error: #gallery-grid not found"
        );

        return;
    }


    // ======================================================
    // CONFIGURATION
    // ======================================================

    const DATA_URL =
        document.body.dataset.galleryDataUrl || "./data/gallery.json";

    const IMAGE_PATH =
        document.body.dataset.galleryImagePath || "./images/gallery/";

    const BATCH_SIZE = 8;

    const LOAD_DISTANCE = 300;


    // ======================================================
    // STATE
    // ======================================================

    let galleryData = [];
    let filteredGalleryData = [];

    let currentIndex = 0;

    let loading = false;

    let finished = false;

    let observer = null;
    let sortMode = sortControl?.value || "date-desc";

    let lightboxIndex = -1;
    let lightboxTrigger = null;
    const lightbox = document.createElement("dialog");
    lightbox.className = "gallery-lightbox";
    lightbox.setAttribute("aria-label", "चित्र दर्शक");
    lightbox.innerHTML = `
      <div class="gallery-lightbox__toolbar">
        <span class="gallery-lightbox__counter" aria-live="polite"></span>
        <div class="gallery-lightbox__tools">
          <button class="gallery-lightbox__zoom" type="button" data-zoom="out" aria-label="ज़ूम कम करें">−</button>
          <span class="gallery-lightbox__zoom-level" aria-live="polite">100%</span>
          <button class="gallery-lightbox__zoom" type="button" data-zoom="in" aria-label="ज़ूम बढ़ाएँ">+</button>
          <button class="gallery-lightbox__zoom" type="button" data-zoom="reset" aria-label="पूरा चित्र दिखाएँ">फिट</button>
          <button class="gallery-lightbox__close" type="button" aria-label="चित्र बंद करें">×</button>
        </div>
      </div>
      <button class="gallery-lightbox__arrow gallery-lightbox__previous" type="button" aria-label="पिछली तस्वीर">‹</button>
      <div class="gallery-lightbox__stage">
        <span class="gallery-lightbox__status" role="status">चित्र लोड हो रहा है…</span>
        <img class="gallery-lightbox__image" alt="">
      </div>
      <button class="gallery-lightbox__arrow gallery-lightbox__next" type="button" aria-label="अगली तस्वीर">›</button>
      <div class="gallery-lightbox__thumbnails" aria-label="तस्वीरें"></div>
    `;
    document.body.append(lightbox);
    const lightboxImage = lightbox.querySelector(".gallery-lightbox__image");
    const lightboxStatus = lightbox.querySelector(".gallery-lightbox__status");
    const lightboxCounter = lightbox.querySelector(".gallery-lightbox__counter");
    const thumbnailStrip = lightbox.querySelector(".gallery-lightbox__thumbnails");
    const previousButton = lightbox.querySelector(".gallery-lightbox__previous");
    const nextButton = lightbox.querySelector(".gallery-lightbox__next");
    const lightboxStage = lightbox.querySelector(".gallery-lightbox__stage");
    const zoomLevel = lightbox.querySelector(".gallery-lightbox__zoom-level");
    let zoomScale = 1;
    let panX = 0;
    let panY = 0;
    let dragStart = null;

    function updateZoom() {
        lightboxImage.style.setProperty("--zoom", String(zoomScale));
        lightboxImage.style.setProperty("--pan-x", panX + "px");
        lightboxImage.style.setProperty("--pan-y", panY + "px");
        zoomLevel.textContent = Math.round(zoomScale * 100) + "%";
        lightboxStage.classList.toggle("is-zoomed", zoomScale > 1);
        lightboxStage.classList.remove("is-dragging");
    }

    function setZoom(nextScale) {
        zoomScale = Math.min(4, Math.max(1, nextScale));
        if (zoomScale === 1) {
            panX = 0;
            panY = 0;
        }
        updateZoom();
    }

    function galleryImageUrl(item) {
        return typeof item.imageUrl === "string" && /^https:\/\//i.test(item.imageUrl)
            ? item.imageUrl
            : IMAGE_PATH + item.fileName;
    }

    function renderLightbox() {
        if (lightboxIndex < 0 || lightboxIndex >= filteredGalleryData.length) return;
        const item = filteredGalleryData[lightboxIndex];
        setZoom(1);
        lightboxImage.hidden = true;
        lightboxStatus.hidden = false;
        lightboxStatus.textContent = "चित्र लोड हो रहा है…";
        lightboxImage.alt = item.imageAlt || item.title || "Gallery image";
        lightboxImage.src = galleryImageUrl(item);
        lightboxCounter.textContent = (lightboxIndex + 1) + " / " + filteredGalleryData.length;
        previousButton.disabled = lightboxIndex === 0;
        nextButton.disabled = lightboxIndex === filteredGalleryData.length - 1;
        thumbnailStrip.replaceChildren();
        const start = Math.max(0, Math.min(lightboxIndex - 2, filteredGalleryData.length - 5));
        filteredGalleryData.slice(start, start + 5).forEach((photo, offset) => {
            const index = start + offset;
            const thumb = document.createElement("button");
            thumb.type = "button";
            thumb.className = "gallery-lightbox__thumbnail";
            thumb.setAttribute("aria-label", "तस्वीर " + (index + 1) + " खोलें");
            thumb.setAttribute("aria-current", index === lightboxIndex ? "true" : "false");
            const image = document.createElement("img");
            image.src = galleryImageUrl(photo);
            image.alt = "";
            image.loading = "lazy";
            thumb.append(image);
            thumb.addEventListener("click", () => { lightboxIndex = index; renderLightbox(); });
            thumbnailStrip.append(thumb);
        });
        [lightboxIndex - 1, lightboxIndex + 1].forEach((index) => {
            if (index >= 0 && index < filteredGalleryData.length) {
                const preload = new Image();
                preload.src = galleryImageUrl(filteredGalleryData[index]);
            }
        });
    }

    lightboxImage.addEventListener("load", () => {
        lightboxImage.hidden = false;
        lightboxStatus.hidden = true;
        setZoom(1);
    });
    lightboxImage.addEventListener("error", () => {
        lightboxImage.hidden = true;
        lightboxStatus.hidden = false;
        lightboxStatus.textContent = "यह तस्वीर लोड नहीं हो सकी।";
    });
    function moveLightbox(direction) {
        const next = lightboxIndex + direction;
        if (next < 0 || next >= filteredGalleryData.length) return;
        lightboxIndex = next;
        renderLightbox();
    }
    function closeLightbox() {
        if (lightbox.open) lightbox.close();
        lightboxIndex = -1;
        if (lightboxTrigger?.isConnected) lightboxTrigger.focus();
    }
    function openLightbox(index, trigger) {
        if (!filteredGalleryData[index]) return;
        lightboxIndex = index;
        lightboxTrigger = trigger;
        renderLightbox();
        if (!lightbox.open) lightbox.showModal();
        lightbox.querySelector(".gallery-lightbox__close").focus();
    }
    lightbox.querySelector(".gallery-lightbox__close").addEventListener("click", closeLightbox);
    lightbox.querySelectorAll("[data-zoom]").forEach((button) => {
        button.addEventListener("click", () => {
            const action = button.dataset.zoom;
            if (action === "in") setZoom(zoomScale + 0.5);
            else if (action === "out") setZoom(zoomScale - 0.5);
            else setZoom(1);
        });
    });
    lightboxStage.addEventListener("wheel", (event) => {
        if (!lightbox.open) return;
        event.preventDefault();
        setZoom(zoomScale + (event.deltaY < 0 ? 0.25 : -0.25));
    }, { passive: false });
    lightboxStage.addEventListener("pointerdown", (event) => {
        if (zoomScale <= 1 || event.pointerType === "touch") return;
        dragStart = { x: event.clientX - panX, y: event.clientY - panY };
        lightboxStage.setPointerCapture(event.pointerId);
        lightboxStage.classList.add("is-dragging");
    });
    lightboxStage.addEventListener("pointermove", (event) => {
        if (!dragStart) return;
        panX = event.clientX - dragStart.x;
        panY = event.clientY - dragStart.y;
        updateZoom();
        lightboxStage.classList.add("is-dragging");
    });
    const stopDragging = () => {
        dragStart = null;
        lightboxStage.classList.remove("is-dragging");
    };
    lightboxStage.addEventListener("pointerup", stopDragging);
    lightboxStage.addEventListener("pointercancel", stopDragging);
    previousButton.addEventListener("click", () => moveLightbox(-1));
    nextButton.addEventListener("click", () => moveLightbox(1));
    lightbox.addEventListener("click", (event) => {
        if (event.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") { event.preventDefault(); moveLightbox(-1); }
        if (event.key === "ArrowRight") { event.preventDefault(); moveLightbox(1); }
    });
    let touchStartX = null;
    lightbox.querySelector(".gallery-lightbox__stage").addEventListener("touchstart", (event) => {
        touchStartX = event.changedTouches[0]?.clientX ?? null;
    }, { passive: true });
    lightbox.querySelector(".gallery-lightbox__stage").addEventListener("touchend", (event) => {
        if (touchStartX === null) return;
        const delta = event.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(delta) > 45) moveLightbox(delta < 0 ? 1 : -1);
    }, { passive: true });



    // ======================================================
    // LOAD GALLERY JSON
    // ======================================================

    try {

        let loadedFromFirestore = false;
        if (document.body.dataset.galleryDataUrl === "./data/temple-gallery.json") {
            try {
                const parts = new Intl.DateTimeFormat("en-CA", {
                    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
                }).formatToParts(new Date());
                const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value]));
                const date = dateParts.year + "-" + dateParts.month + "-" + dateParts.day;
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 3500);
                try {
                    const response = await fetch(
                        "https://asia-south1-jain-community-platform.cloudfunctions.net/getTempleHomeContent",
                        {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ data: { date } }),
                            signal: controller.signal,
                            credentials: "omit"
                        }
                    );
                    if (response.ok) {
                        const payload = await response.json();
                        if (Array.isArray(payload.result?.gallery)) {
                            galleryData = payload.result.gallery;
                            loadedFromFirestore = true;
                        }
                    }
                } finally {
                    clearTimeout(timeout);
                }
            } catch (error) {
                console.warn("Firestore gallery is unavailable; using the static compatibility data.", error);
            }
        }

        if (!loadedFromFirestore) {
            const response = await fetch(DATA_URL + "?v=" + Date.now());
            if (!response.ok) {
                throw new Error(`Unable to load gallery.json. HTTP ${response.status}`);
            }
            galleryData = await response.json();
        }


        // --------------------------------------------------
        // Validate
        // --------------------------------------------------

        if (!Array.isArray(galleryData)) {

            throw new Error(
                "gallery.json must contain an array"
            );

        }


        console.log(
            "Gallery JSON records:",
            galleryData.length
        );


        // --------------------------------------------------
        // Remove records without an image
        //
        // Future placeholder records can remain in JSON,
        // but should not participate in pagination.
        // --------------------------------------------------

        const totalRecords =
            galleryData.length;


        galleryData =
            galleryData.filter(
                item =>
                    item &&
                    ((typeof item.fileName === "string" && item.fileName.trim() !== "") ||
                    (typeof item.imageUrl === "string" && /^https:\/\//i.test(item.imageUrl)))
            );


        console.log(
            "Gallery records with images:",
            galleryData.length
        );


        console.log(
            "Gallery placeholders skipped:",
            totalRecords - galleryData.length
        );


        // Legacy order values are ignored; dates always determine display order.
        galleryData = sortGalleryRecords(galleryData, sortMode);
        if (yearFilter) {
            const years = [...new Set(galleryData.map((item) => String(item.date || "").slice(0, 4)).filter((year) => /^\d{4}$/.test(year)))].sort().reverse();
            years.forEach((year) => {
                const option = document.createElement("option");
                option.value = year;
                option.textContent = year;
                yearFilter.append(option);
            });
        }
        filteredGalleryData = galleryData;
        console.log("Gallery sorted newest → oldest");


        console.table(
            galleryData
        );


    } catch (error) {

        console.error(
            "Gallery JSON error:",
            error
        );


        if (loader) {

            loader.innerHTML = `
                <div class="gallery-error">

                    <strong>
                        Gallery load नहीं हो पाई
                    </strong>

                    <br><br>

                    ${error.message}

                </div>
            `;

        }

        return;

    }


    // ======================================================
    // CREATE GALLERY CARD
    // ======================================================

    function createGalleryCard(item) {

        const card =
            document.createElement("article");


        card.className =
            "gallery-tile";
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", "चित्र खोलें: " + (item.title || item.fileName));


        // ==================================================
        // IMAGE
        // ==================================================

        const imageWrapper =
            document.createElement("div");


        imageWrapper.className =
            "gallery-image-wrapper";


        const image =
            document.createElement("img");


        const imageUrl =
            typeof item.imageUrl === "string" && /^https:\/\//i.test(item.imageUrl)
                ? item.imageUrl
                : IMAGE_PATH + item.fileName;


        image.className =
            "gallery-image";


        image.src =
            imageUrl;


        image.loading =
            "lazy";


        image.decoding =
            "async";


        // --------------------------------------------------
        // IMAGE ALT
        // --------------------------------------------------

        image.alt =
            item.imageAlt || item.title ||
            "Gallery image";


        // --------------------------------------------------
        // IMAGE LOADED
        // --------------------------------------------------

        image.addEventListener(
            "load",
            () => {

                image.classList.add(
                    "is-loaded"
                );

            },
            {
                once: true
            }
        );


        // --------------------------------------------------
        // IMAGE ERROR
        // --------------------------------------------------

        image.addEventListener(
            "error",
            () => {

                console.error(
                    "Image not found:",
                    imageUrl
                );


                imageWrapper.innerHTML = `
                    <div class="image-error">

                        🖼️

                        <br>

                        Image not found

                        <br>

                        <small>
                            ${item.fileName}
                        </small>

                    </div>
                `;

            },
            {
                once: true
            }
        );


        imageWrapper.appendChild(
            image
        );


        // ==================================================
        // DETAILS
        // ==================================================

        const details =
            document.createElement("div");


        details.className =
            "gallery-details";


        // --------------------------------------------------
        // TITLE
        //
        // DIRECTLY FROM gallery.json
        // --------------------------------------------------

        const title =
            document.createElement("span");


        title.className =
            "gallery-title";


        title.textContent =
            item.title ||
            "";


        // --------------------------------------------------
        // SUBTITLE
        //
        // DIRECTLY FROM gallery.json
        // --------------------------------------------------

        const subtitle =
            document.createElement("span");


        subtitle.className =
            "gallery-subtitle";


        subtitle.textContent =
            item.subtitle ||
            "";


        details.appendChild(
            title
        );


        details.appendChild(
            subtitle
        );


        // ==================================================
        // CARD
        // ==================================================

        card.appendChild(
            imageWrapper
        );


        card.appendChild(
            details
        );


        // ==================================================
        // OPEN FULL IMAGE
        // ==================================================

        const openImage = () => openLightbox(filteredGalleryData.indexOf(item), card);

        card.addEventListener("click", openImage);
        card.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openImage();
            }
        });


        return card;

    }


    // ======================================================
    // LOAD NEXT BATCH
    // ======================================================

    function loadNextBatch() {

        if (finished) {
            return;
        }


        if (loading) {
            return;
        }


        if (
            currentIndex >=
            filteredGalleryData.length
        ) {

            finishGallery();

            return;

        }


        loading = true;


        const start =
            currentIndex;


        const end =
            Math.min(
                currentIndex + BATCH_SIZE,
                filteredGalleryData.length
            );


        console.log(
            `Gallery: rendering ${start + 1} → ${end}`
        );


        // Advance before rendering
        currentIndex =
            end;


        // --------------------------------------------------
        // Render cards
        // --------------------------------------------------

        for (
            let i = start;
            i < end;
            i++
        ) {

            const item =
                filteredGalleryData[i];


            if (
                !item ||
                !(typeof item.fileName === "string" && item.fileName.trim() !== "") &&
                !(typeof item.imageUrl === "string" && /^https:\/\//i.test(item.imageUrl))
            ) {

                continue;

            }


            const card =
                createGalleryCard(
                    item
                );


            grid.appendChild(
                card
            );

        }


        loading = false;


        console.log(
            "Gallery: displayed",
            currentIndex,
            "/",
            filteredGalleryData.length
        );


        // --------------------------------------------------
        // Finished
        // --------------------------------------------------

        if (
            currentIndex >=
            filteredGalleryData.length
        ) {

            finishGallery();

        }

    }


    // ======================================================
    // FINISH GALLERY
    // ======================================================

    function finishGallery() {

        if (finished) {
            return;
        }


        finished = true;


        console.log(
            "================================"
        );

        console.log(
            "GALLERY COMPLETE"
        );

        console.log(
            "Displayed:",
            currentIndex
        );

        console.log(
            "Total:",
            filteredGalleryData.length
        );

        console.log(
            "================================"
        );


        if (loader) {

            loader.style.display =
                "none";

        }


        if (endMessage) {

            endMessage.style.display =
                "block";

        }

    }


    // ======================================================
    // INITIAL LOAD AND DATE FILTERS
    // ======================================================

    function applyGalleryFilters() {
        const filters = {
            year: yearFilter?.value,
            month: monthFilter?.value,
            date: dateFilter?.value,
        };
        const activeCount = Object.values(filters).filter(Boolean).length;
        if (filterCount) filterCount.textContent = activeCount ? String(activeCount) : "";
        if (filterClear) filterClear.hidden = activeCount === 0;
        filteredGalleryData = sortGalleryRecords(filterGalleryRecords(galleryData, filters), sortMode);
        currentIndex = 0;
        loading = false;
        finished = false;
        grid.replaceChildren();
        if (endMessage) endMessage.style.display = "none";
        if (loader) loader.style.display = filteredGalleryData.length ? "flex" : "none";
        if (emptyState) {
            emptyState.hidden = filteredGalleryData.length > 0;
            const heading = emptyState.querySelector("strong");
            if (heading) heading.textContent = galleryData.length && !filteredGalleryData.length
                ? "इन फ़िल्टर से कोई तस्वीर नहीं मिली।"
                : "मंदिर की तस्वीरें शीघ्र जोड़ी जाएँगी।";
        }
        if (filteredGalleryData.length) loadNextBatch();
        else finished = true;
    }

    [yearFilter, monthFilter, dateFilter].filter(Boolean).forEach((control) => {
        control.addEventListener("change", applyGalleryFilters);
    });
    sortControl?.addEventListener("change", () => {
        sortMode = sortControl.value;
        applyGalleryFilters();
    });
    filterToggle?.addEventListener("click", () => {
        const expanded = filterToggle.getAttribute("aria-expanded") === "true";
        filterToggle.setAttribute("aria-expanded", String(!expanded));
        if (filterPanel) filterPanel.hidden = expanded;
    });
    filterClear?.addEventListener("click", () => {
        if (yearFilter) yearFilter.value = "";
        if (monthFilter) monthFilter.value = "";
        if (dateFilter) dateFilter.value = "";
        applyGalleryFilters();
    });

    applyGalleryFilters();


    // ======================================================
    // INFINITE SCROLL
    // ======================================================

    if (
        sentinel &&
        typeof IntersectionObserver !==
        "undefined"
    ) {

        console.log(
            "Gallery: IntersectionObserver enabled"
        );


        observer =
            new IntersectionObserver(
                entries => {

                    if (
                        entries.some(
                            entry =>
                                entry.isIntersecting
                        )
                    ) {

                        loadNextBatch();

                    }

                },
                {
                    root: null,

                    rootMargin:
                        `${LOAD_DISTANCE}px 0px`,

                    threshold: 0

                }
            );


        observer.observe(
            sentinel
        );


    } else {

        console.warn(
            "Gallery sentinel not found."
        );


        window.addEventListener(
            "scroll",
            handleScroll,
            {
                passive: true
            }
        );

    }


    // ======================================================
    // SCROLL FALLBACK
    // ======================================================

    function handleScroll() {

        if (
            finished ||
            loading
        ) {

            return;

        }


        const scrollPosition =
            window.innerHeight +
            window.scrollY;


        const pageHeight =
            document.documentElement
                .scrollHeight;


        const remaining =
            pageHeight -
            scrollPosition;


        if (
            remaining <=
            LOAD_DISTANCE
        ) {

            loadNextBatch();

        }

    }


    // ======================================================
    // VIEWPORT SAFETY CHECK
    // ======================================================

    setTimeout(
        () => {

            if (
                !finished &&
                document.documentElement
                    .scrollHeight
                    <=
                    window.innerHeight + 100
            ) {

                console.log(
                    "Viewport not filled. Loading another batch."
                );


                loadNextBatch();

            }

        },
        500
    );

});