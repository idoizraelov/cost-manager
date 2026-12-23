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

  /* Show a message, in red if it is an error */
  function showMessage(element, text, isError) {
    // The error class makes the text red
    element.textContent = text;
    if (isError) {
      element.className = 'error';
    } else {
      // Normal text
      element.className = '';
    }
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

  /* Add a new cost from the form */
  function addNewCost(event) {
    // Stop the page from reloading
    event.preventDefault();
    const message = document.getElementById('addMessage');
    const sum = Number(document.getElementById('costSum').value);
    const descriptionInput = document.getElementById('costDescription');
    const description = descriptionInput.value.trim();
    // The description must not be empty
    if (description === '') {
      showMessage(message, 'Description is required', true);
      return;
    }
    try {
      // db.js checks the other values
      costsDb.addCost({
        sum: sum,
        currency: document.getElementById('costCurrency').value,
        category: document.getElementById('costCategory').value,
        description: description
      });
      // Clear the form for the next cost
      showMessage(message, 'Cost added', false);
      document.getElementById('addCostForm').reset();
    } catch (error) {
      // For example a negative sum
      showMessage(message, error.message, true);
    }
  }

  /* Add one cell to a table row */
  function addCell(row, text) {
    // textContent keeps the text safe
    const cell = document.createElement('td');
    cell.textContent = text;
    row.appendChild(cell);
  }

  /* Show the report of the chosen month */
  function showReport() {
    // Read the chosen month, year and currency
    const month = Number(document.getElementById('reportMonth').value);
    const year = Number(document.getElementById('reportYear').value);
    const currency = document.getElementById('reportCurrency').value;
    const tableBody = document.getElementById('reportBody');
    const totalText = document.getElementById('reportTotal');
    const message = document.getElementById('reportMessage');
    // Clear the old report
    tableBody.textContent = '';
    totalText.textContent = '';
    message.textContent = '';
    try {
      // db.js checks the year and month
      const report = costsDb.getReport(currency, year, month);
      for (const cost of report.costs) {
        // One row for each cost
        const row = document.createElement('tr');
        addCell(row, String(cost.date.day));
        addCell(row, cost.category);
        addCell(row, cost.description);
        // The original sum and currency
        addCell(row, String(cost.sum));
        addCell(row, cost.currency);
        tableBody.appendChild(row);
      }
      // The total in the chosen currency
      const total = report.total;
      totalText.textContent = `Total: ${total.sum} ${total.currency}`;
      if (report.costs.length === 0) {
        showMessage(message, 'No costs for this month', false);
      }
    } catch (error) {
      // For example an empty year
      showMessage(message, error.message, true);
    }
  }

  /* Put this month and year in the controls */
  function setThisMonth() {
    // Months in JS start from 0
    const today = new Date();
    const month = String(today.getMonth() + 1);
    const year = String(today.getFullYear());
    // Fill the report controls
    document.getElementById('reportMonth').value = month;
    document.getElementById('reportYear').value = year;
  }

  /* Connect the buttons to their functions */
  function setupButtons() {
    // Menu buttons open their pages
    for (const page of pages) {
      const button = document.getElementById(page.button);
      button.addEventListener('click', () => showPage(page.section));
    }
    // The cost form
    const form = document.getElementById('addCostForm');
    form.addEventListener('submit', addNewCost);
    // The report button
    const reportButton = document.getElementById('showReportButton');
    reportButton.addEventListener('click', showReport);
  }

  /* Start the app */
  async function start() {
    // Prepare the page
    setupButtons();
    setThisMonth();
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
