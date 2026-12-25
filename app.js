/*
  app.js - the user interface of the Cost Manager.
  All the code is inside this function, so nothing is global.
*/
(function () {
  // Our own exchange rates file
  const defaultUrl = 'https://cost-manager-frontend-course.onrender.com/' +
    'rates.json';

  // Open the database from db.js
  const costsDb = db.openCostsDB('costsdb', 1);

  // Menu buttons and the pages they open
  const pages = [
    { button: 'addNavButton', section: 'addSection' },
    { button: 'reportNavButton', section: 'reportSection' },
    { button: 'chartsNavButton', section: 'chartsSection' },
    { button: 'settingsNavButton', section: 'settingsSection' }
  ];

  // The charts on the screen, null if none
  let pieChart = null;
  let barChart = null;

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

  /* Show the pie chart of the chosen month */
  function showPieChart() {
    // Read the chosen month, year and currency
    const month = Number(document.getElementById('pieMonth').value);
    const year = Number(document.getElementById('pieYear').value);
    const currency = document.getElementById('pieCurrency').value;
    const message = document.getElementById('pieMessage');
    message.textContent = '';
    // Remove the old chart before drawing again
    if (pieChart !== null) {
      pieChart.destroy();
      pieChart = null;
    }
    try {
      // Totals of each category
      const pieTotals = costsDb.getCategoryTotals(currency, year, month);
      if (pieTotals.categories.length === 0) {
        showMessage(message, 'No costs for this month', false);
        return;
      }
      // Draw the new chart
      pieChart = new Chart(document.getElementById('pieCanvas'), {
        type: 'pie',
        data: {
          labels: pieTotals.categories,
          datasets: [{ label: currency, data: pieTotals.totals }]
        },
        // Fill the chart box
        options: { maintainAspectRatio: false }
      });
    } catch (error) {
      // For example an empty year
      showMessage(message, error.message, true);
    }
  }

  /* Show the bar chart of the chosen year */
  function showBarChart() {
    // Read the chosen year and currency
    const year = Number(document.getElementById('barYear').value);
    const currency = document.getElementById('barCurrency').value;
    const message = document.getElementById('barMessage');
    message.textContent = '';
    // Remove the old chart before drawing again
    if (barChart !== null) {
      barChart.destroy();
      barChart = null;
    }
    try {
      // One total for each month
      const totals = costsDb.getMonthlyTotals(currency, year);
      barChart = new Chart(document.getElementById('barCanvas'), {
        type: 'bar',
        data: {
          // Month names under the bars
          labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
            'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
          datasets: [{ label: currency, data: totals }]
        },
        // Fill the chart box
        options: { maintainAspectRatio: false }
      });
    } catch (error) {
      // For example an empty year
      showMessage(message, error.message, true);
    }
  }

  /* Update the open report and charts after new rates */
  function refreshPages() {
    // Only if the report is already shown
    if (document.getElementById('reportTotal').textContent !== '') {
      showReport();
    }
    // Only charts that are already shown
    if (pieChart !== null) {
      showPieChart();
    }
    // The same for the bar chart
    if (barChart !== null) {
      showBarChart();
    }
  }

  /* Choose the URL to load */
  function chooseUrl(customUrl) {
    // Empty means our own file
    if (customUrl === '') {
      return defaultUrl;
    }
    // The user's own URL
    return customUrl;
  }

  /* Show the URL that is used now */
  function showActiveUrl() {
    // Default or custom
    const savedUrl = costsDb.getRatesUrl();
    let urlType = 'custom';
    if (savedUrl === '') {
      urlType = 'default';
    }
    // Show the active rates address and its source
    document.getElementById('activeUrl').textContent =
      `Active URL (${urlType}): ${chooseUrl(savedUrl)}`;
  }

  /* Turn the settings buttons off while loading */
  function lockButtons(isLocked) {
    // Two loads at once can mix the rates
    document.getElementById('saveUrlButton').disabled = isLocked;
    document.getElementById('defaultUrlButton').disabled = isLocked;
  }

  /* Change the rates URL, empty means default */
  async function changeUrl(newUrl) {
    // Try the URL before saving it
    const message = document.getElementById('settingsMessage');
    message.textContent = '';
    lockButtons(true);
    const isLoaded = await loadRates(chooseUrl(newUrl));
    lockButtons(false);
    if (isLoaded) {
      // Clear an old error in the header
      document.getElementById('ratesStatus').textContent = '';
      costsDb.setRatesUrl(newUrl);
      document.getElementById('ratesUrlInput').value = newUrl;
      // Show the new URL and rates
      showActiveUrl();
      refreshPages();
      showMessage(message, 'URL saved', false);
    } else {
      // The old URL and rates stay
      showMessage(message, 'Failed to load rates', true);
    }
  }

  /* Save the URL from the settings page */
  function saveUrl() {
    // Read the new URL
    const newUrl = document.getElementById('ratesUrlInput').value.trim();
    const isWebUrl = newUrl.startsWith('http://') ||
      newUrl.startsWith('https://');
    // Empty is fine, it means default
    if (newUrl !== '' && !isWebUrl) {
      const message = document.getElementById('settingsMessage');
      showMessage(message, 'URL must start with http:// or https://', true);
      return;
    }
    // Load it and save it
    changeUrl(newUrl);
  }

  /* Put this month and year in the controls */
  function setThisMonth() {
    // Months in JS start from 0
    const today = new Date();
    const month = String(today.getMonth() + 1);
    const year = String(today.getFullYear());
    document.getElementById('reportMonth').value = month;
    document.getElementById('reportYear').value = year;
    // The pie and bar charts too
    document.getElementById('pieMonth').value = month;
    document.getElementById('pieYear').value = year;
    document.getElementById('barYear').value = year;
  }

  /* Connect the buttons to their functions */
  function setupButtons() {
    // Menu buttons open their pages
    for (const page of pages) {
      const button = document.getElementById(page.button);
      button.addEventListener('click', () => showPage(page.section));
    }
    // The form and the report button
    const form = document.getElementById('addCostForm');
    form.addEventListener('submit', addNewCost);
    const reportButton = document.getElementById('showReportButton');
    reportButton.addEventListener('click', showReport);
    // Chart buttons
    const pieButton = document.getElementById('showPieButton');
    pieButton.addEventListener('click', showPieChart);
    const barButton = document.getElementById('showBarButton');
    barButton.addEventListener('click', showBarChart);
    // Settings buttons
    const saveButton = document.getElementById('saveUrlButton');
    saveButton.addEventListener('click', saveUrl);
    const defaultButton = document.getElementById('defaultUrlButton');
    // Empty text means the default URL
    defaultButton.addEventListener('click', () => changeUrl(''));
  }

  /* Start the app */
  async function start() {
    // Prepare the page
    setupButtons();
    setThisMonth();
    showPage('addSection');
    // Show the saved URL in the settings
    const savedUrl = costsDb.getRatesUrl();
    document.getElementById('ratesUrlInput').value = savedUrl;
    showActiveUrl();
    // Load the rates when the page opens
    lockButtons(true);
    const isLoaded = await loadRates(chooseUrl(savedUrl));
    lockButtons(false);
    if (isLoaded) {
      refreshPages();
    } else {
      // The last saved rates stay
      const status = document.getElementById('ratesStatus');
      status.textContent = 'Failed to load rates';
    }
  }

  // Run the app
  start();
})();
