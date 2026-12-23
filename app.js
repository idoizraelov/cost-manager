/*
  app.js - the user interface of the Cost Manager.
  All the code is inside this function, so nothing is global.
*/
(function () {
  // Our own exchange rates file
  const defaultUrl = 'rates.json';

  // Open the database from db.js
  const costsDb = db.openCostsDB('costsdb', 1);

  // Menu buttons and the pages they open
  const pages = [
    { button: 'addNavButton', section: 'addSection' },
    { button: 'reportNavButton', section: 'reportSection' },
    // Charts and settings
    { button: 'chartsNavButton', section: 'chartsSection' },
    { button: 'settingsNavButton', section: 'settingsSection' }
  ];

  /* Show one page and hide the others */
  function showPage(sectionId) {
    // Hide all the pages
    for (const page of pages) {
      document.getElementById(page.section).style.display = 'none';
    }
    // Show the chosen page
    document.getElementById(sectionId).style.display = 'block';
  }

  /* Get the rates from a URL, return true if it worked */
  async function loadRates(url) {
    // Get the JSON file from the server
    try {
      const response = await fetch(url);
      // fetch does not throw on a 404
      if (!response.ok) {
        throw new Error('Request failed');
      }
      // db.js checks the rates and saves them
      const rates = await response.json();
      costsDb.setExchangeRates(rates);
      return true;
    } catch (error) {
      // Bad URL, no connection or bad JSON
      return false;
    }
  }

  /* Connect the buttons to their functions */
  function setupButtons() {
    // Menu buttons open their pages
    for (const page of pages) {
      const button = document.getElementById(page.button);
      // Open the page on click
      button.addEventListener('click', () => showPage(page.section));
    }
  }

  /* Start the app */
  async function start() {
    // Prepare the page
    setupButtons();
    showPage('addSection');
    // Load the rates when the page opens
    const isLoaded = await loadRates(defaultUrl);
    if (!isLoaded) {
      const status = document.getElementById('ratesStatus');
      status.textContent = 'Failed to load rates';
    }
  }

  // Run the app
  start();
})();
