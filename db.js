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

  /* Read the decimal value of a positive amount or rate */
  function fraction(value) {
    // Small rates can be written as 1e-7
    const [digits, exponent = '0'] = String(value).split('e');
    const [whole, decimals = ''] = digits.split('.');
    const power = Number(exponent) - decimals.length;
    // Keep both parts as integers until the final rounding
    const numerator = BigInt(whole + decimals);
    if (power > 0) {
      const integer = numerator * 10n ** BigInt(power);
      return { numerator: integer, denominator: 1n };
    }
    // For example 19.95 becomes 1995 over 100
    return { numerator: numerator, denominator: 10n ** BigInt(-power) };
  }

  /* Convert without rounding individual costs */
  function convert(sum, from, to, rates) {
    // Divide by the source rate and multiply by the target rate
    const amount = fraction(sum);
    const source = rates[from];
    const target = rates[to];
    // Keep the conversion as one fraction
    return {
      numerator: amount.numerator * source.denominator * target.numerator,
      denominator: amount.denominator * source.numerator * target.denominator
    };
  }

  // Add amounts using the smallest common denominator
  function addAmounts(left, right) {
    // Find the greatest common divisor of the denominators
    let a = left.denominator;
    let b = right.denominator;
    while (b !== 0n) {
      // Repeat until the division is exact
      const remainder = a % b;
      a = b;
      b = remainder;
    }
    // Scale both numerators to the same denominator
    const leftFactor = right.denominator / a;
    const rightFactor = left.denominator / a;
    // Add the scaled values using their common denominator
    return {
      numerator: left.numerator * leftFactor + right.numerator * rightFactor,
      denominator: left.denominator * leftFactor
    };
  }

  // Round a positive total to cents, with half a cent going up
  function roundTotal(amount) {
    // Integer division drops the remainder after adding half a cent
    const scaled = amount.numerator * 100n;
    const cents = (scaled + amount.denominator / 2n) / amount.denominator;
    return Number(`${cents}e-2`);
  }

  /* Prepare the four exchange rates once per calculation */
  function exactRates(rates) {
    // Keep the original rates in localStorage as numbers
    const result = {};
    for (const currency of currencies) {
      result[currency] = fraction(rates[currency]);
    }
    return result;
  }

  // Use the same rounding for the report and the pie chart
  function totalFor(costs, currency, rates) {
    // Add the converted amounts before rounding to cents
    let total = { numerator: 0n, denominator: 1n };
    for (const cost of costs) {
      const amount = convert(cost.sum, cost.currency, currency, rates);
      total = addAmounts(total, amount);
    }
    // The public methods return ordinary numbers
    return roundTotal(total);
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
      const rates = exactRates(this.getExchangeRates());
      const costs = loadItem(this.#costsKey, []);
      const reportCosts = [];
      for (const cost of costs) {
        // Only the costs of this month
        const date = cost.date;
        if (date.year === reportYear && date.month === reportMonth) {
          // Keep the original sum and currency
          reportCosts.push({
            sum: cost.sum, currency: cost.currency,
            category: cost.category, description: cost.description,
            // The year and month are already part of the report
            date: { day: date.day }
          });
        }
      }
      // Round the total to 2 digits
      const roundedSum = totalFor(reportCosts, currency, rates);
      return { year: reportYear, month: reportMonth, costs: reportCosts,
        total: { currency: currency, sum: roundedSum } };
    }

    /* Get the total of each category, for the pie chart */
    getCategoryTotals(currency, year, month) {
      // Start from the report of the month
      const report = this.getReport(currency, year, month);
      const rates = exactRates(this.getExchangeRates());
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
        // Each slice includes only costs from this category
        const items = report.costs.filter(cost =>
          cost.category === category);
        totals.push(totalFor(items, currency, rates));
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
