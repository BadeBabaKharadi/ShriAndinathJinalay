document.addEventListener("DOMContentLoaded", async function () {

    console.log("Loading common components");

    async function loadComponent(
        elementId,
        file
    ) {

        const element =
            document.getElementById(elementId);


        if (!element) {

            console.warn(
                `Component container #${elementId} not found`
            );

            return;

        }


        try {

            const response =
                await fetch(file);


            if (!response.ok) {

                throw new Error(
                    `HTTP ${response.status}`
                );

            }


            const html =
                await response.text();


            element.innerHTML =
                html;


        } catch (error) {

            console.error(
                `Unable to load ${file}`,
                error
            );

        }

    }

    function highlightCurrentPage() {

        const currentPage =
            window.location.pathname
                .split("/")
                .pop() || "index.html";

        const allPageLinks = [
            ...document.querySelectorAll(".main-nav .nav-link"),
            ...document.querySelectorAll(".mobile-bottom-nav .bottom-nav-link")
        ];

        allPageLinks.forEach(link => {
            const href = link.getAttribute("href");
            const isActive = href === currentPage;
            link.classList.toggle("active", isActive);
        });

    }

    // ----------------------------------------
    // Load navbar
    // ----------------------------------------

    const navbarFile = document.body.dataset.siteSection === "temple"
        ? "./components/temple-navbar.html"
        : document.body.dataset.siteSection === "chaturmas"
          ? "./components/chaturmas-navbar.html"
          : "./components/navbar.html";

    await loadComponent("navbar", navbarFile);


    // ----------------------------------------
    // Load footer
    // ----------------------------------------

    await loadComponent(
        "footer",
        "./components/footer.html"
    );

    highlightCurrentPage();

    // ----------------------------------------
    // Mobile navigation
    // ----------------------------------------

    const navToggle =
        document.getElementById("nav-toggle");


    const navLinks =
        document.getElementById("nav-links");


    if (
        navToggle &&
        navLinks
    ) {

        navToggle.addEventListener(
            "click",
            function () {

                navLinks.classList.toggle(
                    "open"
                );

            }
        );

    }

    if (typeof window.loadTempleHome === "function") {
        await window.loadTempleHome();
    } else if (typeof loadHomeData === "function") {
        await loadHomeData();
    }

});