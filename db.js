/*
  db.js - a simple library that keeps the costs in localStorage.
  Loading this file adds only one global property: db.
*/
(function () {
  // The supported currencies
  const currencies = ['USD', 'ILS', 'GBP', 'EURO'];

  // Used until real rates are saved
  const defaultRates = { USD: 1, GBP: 0.6, EURO: 0.7, ILS: 3.4 };

  /* Check that a value is a real number */
  function isNumber(amount) {
    // NaN is also of type number
    if (typeof amount !== 'number' || Number.isNaN(amount)) {
      return false;
    }
    // Infinity is not a real sum
    return amount !== Infinity && amount !== -Infinity;
  }

  /* Check that a value is a whole number */
  function isWholeNumber(amount) {
    // 3 is whole, 3.5 is not
    return isNumber(amount) && Math.floor(amount) === amount;
  }

  /* Check the fields of a new cost */
  function checkCost(cost) {
    // The cost must be an object
    if (!cost || typeof cost !== 'object') {
      throw new Error('Invalid cost');
    }
    // The sum must be a positive number
    if (!isNumber(cost.sum) || cost.sum <= 0) {
      throw new Error('Invalid sum');
    }
    // Only our four currencies
    if (!currencies.includes(cost.currency)) {
      throw new Error('Invalid currency');
    }
    // Category must not be empty or only spaces
    if (typeof cost.category !== 'string' || cost.category.trim() === '') {
      throw new Error('Invalid category');
    }
    // Description can be empty text
    if (typeof cost.description !== 'string') {
      throw new Error('Invalid description');
    }
  }

  /* Check that all the rates are good */
  function areRatesValid(rates) {
    // The rates must be an object
    if (!rates || typeof rates !== 'object') {
      return false;
    }
    // Every currency needs a positive rate
    for (const currency of currencies) {
      if (!isNumber(rates[currency]) || rates[currency] <= 0) {
        return false;
      }
    }
    // All four rates are fine
    return true;
  }

  /* Convert a sum from one currency to another */
  function convert(sum, from, to, rates) {
    // First to USD, then to the other currency
    return (sum / rates[from]) * rates[to];
  }

  /* Round a report or category total to two decimal places */
  function roundTotal(amount) {
    // Correct small floating-point errors at the half-cent boundary
    return Math.round(amount * 100 + 0.000001) / 100;
  }

  /* Read a saved item from localStorage */
  function loadItem(key, defaultItem) {
    // Nothing saved yet
    const text = localStorage.getItem(key);
    if (text === null) {
      return defaultItem;
    }
    try {
      // Turn the text back into an object
      const savedItem = JSON.parse(text);
      // Wrong type, so it is damaged
      if (savedItem === null || typeof savedItem !== typeof defaultItem) {
        return defaultItem;
      }
      return savedItem;
    } catch (error) {
      // The saved text is not JSON
      return defaultItem;
    }
  }

  /* A costs database that lives in localStorage */
  class CostsDatabase {
    // Private storage keys
    #costsKey;
    #ratesKey;
    #urlKey;

    /* Make the storage keys from the name and version */
    constructor(name, version) {
      // For example costsdb_v1_costs
      this.#costsKey = `${name}_v${version}_costs`;
      this.#ratesKey = `${name}_v${version}_rates`;
      this.#urlKey = `${name}_v${version}_url`;
    }

    /* Add a new cost item with today's date */
    addCost(cost) {
      // Stop if the item is not valid
      checkCost(cost);
      // Months in JS start from 0
      const today = new Date();
      const date = {
        year: today.getFullYear(),
        month: today.getMonth() + 1,
        day: today.getDate()
      };
      // Save it with the other costs
      const costs = loadItem(this.#costsKey, []);
      costs.push({
        sum: cost.sum, currency: cost.currency, category: cost.category,
        description: cost.description, date: date
      });
      localStorage.setItem(this.#costsKey, JSON.stringify(costs));
      // Return the new item without the date
      return { sum: cost.sum, currency: cost.currency,
        category: cost.category, description: cost.description };
    }

    /* Get a detailed report of one month */
    getReport(currency, year, month) {
      // Use this month if no date is given
      const today = new Date();
      const reportYear = year === undefined ? today.getFullYear() : year;
      const reportMonth = month === undefined ? today.getMonth() + 1 : month;
      // Check the currency, year and month
      if (!currencies.includes(currency)) {
        throw new Error('Invalid currency');
      }
      if (!isWholeNumber(reportYear) || reportYear < 1) {
        throw new Error('Invalid year');
      }
      // Months are 1 to 12
      if (!isWholeNumber(reportMonth) || reportMonth < 1 ||
        reportMonth > 12) {
        throw new Error('Invalid month');
      }
      // Go over all the saved costs
      const rates = this.getExchangeRates();
      const costs = loadItem(this.#costsKey, []);
      const reportCosts = [];
      let totalSum = 0;
      for (const cost of costs) {
        // Only the costs of this month
        const date = cost.date;
        if (date.year === reportYear && date.month === reportMonth) {
          // Keep the original sum and currency
          reportCosts.push({
            sum: cost.sum, currency: cost.currency,
            category: cost.category, description: cost.description,
            date: { day: date.day }
          });
          // Add the sum in the report currency
          totalSum += convert(cost.sum, cost.currency, currency, rates);
        }
      }
      // Round the total to 2 digits
      const roundedSum = roundTotal(totalSum);
      return { year: reportYear, month: reportMonth, costs: reportCosts,
        total: { currency: currency, sum: roundedSum } };
    }

    /* Get the total of each category, for the pie chart */
    getCategoryTotals(currency, year, month) {
      // Start from the report of the month
      const report = this.getReport(currency, year, month);
      const rates = this.getExchangeRates();
      const categories = [];
      for (const cost of report.costs) {
        // Keep each category only once
        if (!categories.includes(cost.category)) {
          categories.push(cost.category);
        }
      }
      // Totals in the same order
      const totals = [];
      for (const category of categories) {
        let sum = 0;
        for (const cost of report.costs) {
          // Add only the costs of this category
          if (cost.category === category) {
            sum += convert(cost.sum, cost.currency, currency, rates);
          }
        }
        // Round to 2 digits
        totals.push(roundTotal(sum));
      }
      // For example ['Food', 'Car'] and [50, 120]
      return { categories: categories, totals: totals };
    }

    /* Get the total of each month, for the bar chart */
    getMonthlyTotals(currency, year) {
      // Index 0 is January
      const totals = [];
      for (let month = 1; month <= 12; month++) {
        // The report total of one month
        const report = this.getReport(currency, year, month);
        totals.push(report.total.sum);
      }
      // One total for each month
      return totals;
    }

    /* Check and save new exchange rates */
    setExchangeRates(rates) {
      // Do not save bad rates
      if (!areRatesValid(rates)) {
        throw new Error('Invalid rates');
      }
      // Save them for the reports
      localStorage.setItem(this.#ratesKey, JSON.stringify(rates));
    }

    /* Get the saved rates or the default rates */
    getExchangeRates() {
      // Default rates until real ones are saved
      const rates = loadItem(this.#ratesKey, defaultRates);
      if (!areRatesValid(rates)) {
        return defaultRates;
      }
      // The last saved rates
      return rates;
    }

    /* Get the saved rates URL */
    getRatesUrl() {
      // Empty text if no URL was saved
      return loadItem(this.#urlKey, '');
    }

    /* Save the rates URL */
    setRatesUrl(url) {
      // The URL must be text
      if (typeof url !== 'string') {
        throw new Error('Invalid URL');
      }
      // Saved as JSON like the other items
      localStorage.setItem(this.#urlKey, JSON.stringify(url));
    }
  }

  /* Open a costs database */
  function openCostsDB(databaseName, databaseVersion) {
    // Check the name and the version
    if (typeof databaseName !== 'string' || databaseName.trim() === '') {
      throw new Error('Invalid database name');
    }
    // Versions start from 1
    if (!isWholeNumber(databaseVersion) || databaseVersion < 1) {
      throw new Error('Invalid database version');
    }
    // Create the database object
    return new CostsDatabase(databaseName, databaseVersion);
  }

  // Add db to the global object
  window.db = {
    openCostsDB: openCostsDB
  };
})();
