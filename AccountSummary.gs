/**
 * Gets an account-wise summary over a specific period.
 *
 * ALGORITHM (avoids double-counting with storedOpeningBalance):
 *   1. Start every account's "closing" at its currentBalance
 *      (the live, authoritative balance maintained by the app).
 *   2. Walk all transactions:
 *        - isAfterPeriod  → reverse the effect from closing
 *          (it's baked into currentBalance but outside our window)
 *        - isInPeriod     → bucket into income / expense / transfers
 *        - isBeforePeriod → already reflected in currentBalance; no action
 *   3. opening = closing − (income − expense + transfers)
 *      This gives the account balance at the instant before startDate.
 *
 * @param {string} startDateStr - Start date string (yyyy-MM-dd or locale)
 * @param {string} endDateStr   - End date string
 * @returns {Object[]} Array of account performance rows.
 */
function getAccountSummaryData(startDateStr, endDateStr) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName = (typeof SHEET_NAMES !== 'undefined' && SHEET_NAMES.TRANSACTIONS)
      ? SHEET_NAMES.TRANSACTIONS : 'Transactions';

    // ── Date range ──────────────────────────────────────────────────────────
    const now = new Date();
    const startDate = startDateStr ? parseDateOnly(startDateStr)
                                   : new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const endDate   = endDateStr   ? parseDateOnly(endDateStr) : now;

    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    // ── Seed every account from its live currentBalance ──────────────────────
    const accounts = getAccounts();
    const accMap = {};
    const nameToId = {};

    accounts.forEach(function (acc) {
      // For liabilities (Credit Card / Loan) the balance is conceptually negative.
      let currentBal = acc.currentBalance;
      if (['Credit Card', 'Loan'].indexOf(acc.type) >= 0) {
        currentBal = -Math.abs(currentBal);
      }
      accMap[acc.id] = {
        name:      acc.name,
        type:      acc.type,
        closing:   currentBal, // authoritative; post-period txns will be reversed out
        income:    0,
        expense:   0,
        transfers: 0
      };
      if (acc.name) {
        nameToId[String(acc.name).trim().toLowerCase()] = acc.id;
      }
    });

    function resolveAccId(idOrName) {
      if (!idOrName) return null;
      const str = String(idOrName).trim();
      if (accMap[str]) return str;
      const lower = str.toLowerCase();
      if (nameToId[lower] && accMap[nameToId[lower]]) return nameToId[lower];
      return null;
    }

    // ── Walk all transactions ────────────────────────────────────────────────
    const txSheet = ss.getSheetByName(sheetName);
    if (txSheet && txSheet.getLastRow() >= 2) {
      const data = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 12).getValues();

      data.forEach(function (row) {
        if (!row[0]) return;

        let txDate = parseDateOnly(row[2]);
        if (!txDate) return;
        txDate.setHours(0, 0, 0, 0);

        const safeStr = function (v) { return (v === null || v === undefined) ? '' : String(v); };
        const safeNum = function (v) { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

        const txId         = safeStr(row[0]);
        const accountId    = safeStr(row[1]);
        const type         = safeStr(row[3]);
        const amount       = safeNum(row[5]);
        const toAccountId  = safeStr(row[8]);
        const transferType = safeStr(row[10]);

        const isAfterPeriod = txDate > endDate;
        const isInPeriod    = txDate >= startDate && !isAfterPeriod;
        // isBeforePeriod: txDate < startDate → already in currentBalance, no action

        /**
         * Apply a transaction effect to an account.
         * @param {string} accIdOrName - Account ID or Name
         * @param {number} effect  - Net change this transaction made to the account
         *                          (+ve = money added, -ve = money removed)
         * @param {string} bucket  - 'income' | 'expense' | 'transfer' | ''
         * @param {number} bucketAmt - Unsigned amount for the bucket display
         */
        function apply(accIdOrName, effect, bucket, bucketAmt) {
          const accId = resolveAccId(accIdOrName);
          if (!accId || !accMap[accId]) return;
          if (isAfterPeriod) {
            // Reverse out: this tx is in currentBalance but beyond our window.
            accMap[accId].closing -= effect;
          } else if (isInPeriod) {
            // Track in the appropriate bucket.
            if (bucket === 'income') {
              accMap[accId].income += bucketAmt;
            } else if (bucket === 'expense') {
              accMap[accId].expense += bucketAmt;
            } else if (bucket === 'transfer') {
              accMap[accId].transfers += effect; // signed
            }
          }
          // isBeforePeriod: no action — already embedded in currentBalance
        }

        if (type === 'Income') {
          apply(accountId, amount, 'income', amount);

        } else if (type === 'Expense') {
          apply(accountId, -amount, 'expense', amount);

        } else if (type === 'Transfer') {
          if (txId.endsWith('_OUT')) {
            apply(accountId, -amount, 'transfer', amount);
          } else if (txId.endsWith('_IN')) {
            apply(accountId, amount, 'transfer', amount);
          } else if (transferType === 'account') {
            // Unpaired transfer: source loses money; destination gains money.
            apply(accountId,   -amount, 'transfer', amount);
            apply(toAccountId,  amount, 'transfer', amount);
          } else if (transferType === 'FromExternal') {
            // Money arrives from outside — credit the account.
            apply(accountId, amount, 'transfer', amount);
          } else {
            // Money leaves to outside — debit the account.
            apply(accountId, -amount, 'transfer', amount);
          }
        }
      });
    }

    // ── Build result ─────────────────────────────────────────────────────────
    const result = [];
    Object.keys(accMap).forEach(function (accId) {
      const acc = accMap[accId];
      // Net income/expense (does not include transfers in the net savings display)
      const net     = acc.income - acc.expense;
      // Opening = what was in the account just before the period started
      // = closing (end of period) minus everything that happened during the period
      const netPeriodEffect = acc.income - acc.expense + acc.transfers;
      const opening = acc.closing - netPeriodEffect;

      result.push({
        name:      acc.name,
        type:      acc.type,
        opening:   Math.round(opening       * 100) / 100,
        income:    Math.round(acc.income    * 100) / 100,
        expense:   Math.round(acc.expense   * 100) / 100,
        transfers: Math.round(acc.transfers * 100) / 100,
        net:       Math.round(net           * 100) / 100,
        closing:   Math.round(acc.closing   * 100) / 100
      });
    });

    // Sort accounts account-wise by Account Type
    result.sort(function (a, b) {
      const typeA = (a.type || '').toLowerCase();
      const typeB = (b.type || '').toLowerCase();
      if (typeA !== typeB) return typeA.localeCompare(typeB);
      const nameA = (a.name || '').toLowerCase();
      const nameB = (b.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return result;
  } catch (e) {
    Logger.log('Error in getAccountSummaryData: ' + e.message);
    return [];
  }
}
