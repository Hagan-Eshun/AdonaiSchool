document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("site-search-form");
  const input = document.getElementById("site-search-input");
  const status = document.getElementById("site-search-status");
  const results = document.getElementById("site-search-results");
  const currentYear = document.getElementById("current-year");
  if (!form || !input || !status || !results) return;
  if (currentYear) currentYear.textContent = String(new Date().getFullYear());

  const pages = [
    {url:"index.html", title:"Home"},
    {url:"our-school.html", title:"Our school"},
    {url:"admissions.html", title:"Admissions"},
    {url:"teacher-application.html", title:"Careers and teacher applications"},
    {url:"news.html", title:"News and notices"},
    {url:"portal.html", title:"School portals"},
    {url:"student-portal.html", title:"Student portal"},
    {url:"parent-portal.html", title:"Parent portal"},
    {url:"teacher-portal.html", title:"Teacher portal"},
  ];
  let pageIndexPromise;

  function termsFor(value) {
    return value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  }

  function extractPage(page, html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const main = parsed.querySelector("main");
    if (!main) throw new Error(`The ${page.title} page does not contain searchable content.`);
    main.querySelectorAll("script, style, noscript, template").forEach(element => element.remove());
    return {title:page.title, url:page.url, text:main.textContent.replace(/\s+/g, " ").trim()};
  }

  async function loadPageIndex() {
    if (!pageIndexPromise) {
      pageIndexPromise = Promise.all(pages.map(async page => {
        const response = await fetch(page.url, {credentials:"same-origin"});
        if (!response.ok) throw new Error(`${page.title} could not be searched (${response.status}).`);
        return extractPage(page, await response.text());
      }));
    }
    return pageIndexPromise;
  }

  async function loadAnnouncements() {
    const response = await fetch("api/announcements.php", {credentials:"same-origin"});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("Published news could not be searched because the announcements service returned an unreadable response.");
    }
    if (!response.ok) throw new Error(data.error || "Published news could not be searched.");
    if (!Array.isArray(data.announcements)) throw new Error("The announcements service returned an invalid news list.");
    return data.announcements.map(announcement => ({
      title:announcement.title,
      url:"news.html",
      text:[announcement.category, announcement.title, announcement.body].join(" ")
    }));
  }

  function createResult(result, queryTerms) {
    const normalizedText = result.text.toLocaleLowerCase();
    let firstMatch = -1;
    queryTerms.forEach(term => {
      const index = normalizedText.indexOf(term);
      if (index >= 0 && (firstMatch < 0 || index < firstMatch)) firstMatch = index;
    });
    const start = Math.max(0, firstMatch - 85);
    const end = Math.min(result.text.length, start + 220);
    const snippet = `${start > 0 ? "…" : ""}${result.text.slice(start, end).trim()}${end < result.text.length ? "…" : ""}`;
    const link = document.createElement("a");
    link.className = "search-result";
    link.href = result.url;
    const title = document.createElement("strong");
    title.textContent = result.title;
    const description = document.createElement("p");
    description.textContent = snippet;
    const location = document.createElement("span");
    location.textContent = result.url;
    link.append(title, description, location);
    return link;
  }

  async function search(query) {
    const queryTerms = termsFor(query);
    if (!queryTerms.length) {
      status.textContent = "Enter a word or phrase to search.";
      results.replaceChildren();
      return;
    }

    status.textContent = "Searching school pages and published news…";
    results.replaceChildren();
    form.querySelector("button").disabled = true;
    try {
      const [pageResults, announcementResponse] = await Promise.all([
        loadPageIndex(),
        loadAnnouncements().then(value => ({value}), error => ({error}))
      ]);
      if (announcementResponse.error) {
        console.error("Could not search published school news.", announcementResponse.error);
      }
      const announcementResults = announcementResponse.value || [];
      const matches = [...pageResults, ...announcementResults]
        .filter(result => {
          const text = result.text.toLocaleLowerCase();
          return queryTerms.every(term => text.includes(term));
        })
        .sort((left, right) => {
          const count = result => queryTerms.reduce(
            (total, term) => total + (result.text.toLocaleLowerCase().split(term).length - 1),
            0
          );
          return count(right) - count(left);
        });
      if (!matches.length) {
        status.textContent = "No results found. Try different words.";
        return;
      }
      results.replaceChildren(...matches.map(result => createResult(result, queryTerms)));
      status.textContent = `${matches.length} result${matches.length === 1 ? "" : "s"} found.` +
        (announcementResponse.error ? " Published news could not be searched." : "");
    } catch (error) {
      console.error("Could not search the school website.", error);
      status.textContent = error.message;
    } finally {
      form.querySelector("button").disabled = false;
    }
  }

  window.performSearch = search;

  const headerInput = document.getElementById("header-search-input");
  const initialQuery = new URLSearchParams(window.location.search).get("q") || "";
  input.value = initialQuery;
  if (headerInput && initialQuery) {
    headerInput.value = initialQuery;
  }
  if (initialQuery) search(initialQuery);

  form.addEventListener("submit", event => {
    event.preventDefault();
    const query = input.value.trim();
    if (headerInput) headerInput.value = query;
    const url = new URL(window.location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
    search(query);
  });
});
