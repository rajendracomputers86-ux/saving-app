/**
 * ========================================================================
 * SmartDash — Personal Finance Tracker
 * Google Apps Script Backend (Code.gs)
 * ========================================================================
 * 
 * This file powers the SmartDash personal finance web app.
 * It manages spreadsheet data for accounts, transactions, budgets,
 * savings goals, loans, recurring transactions, net worth tracking,
 * and financial insights.
 * 
 * Frontend (JavaScript.html) calls these functions via google.script.run.
 * All public functions return JSON-serializable objects.
 * 
 * @author SmartDash Team
 * @version 2.0
 * ========================================================================
 */

// ========================================================================
//  CONSTANTS
// ========================================================================

const AUTHORITATIVE_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbySI54cBLRYhuzFlD0MTDj8XEAvKpf_TP3KVqiWGAhPOT-To9kZPYeRIf4-IDg68XEh/exec';

const SHEET_NAMES = {
  ACCOUNTS: 'Accounts',
  TRANSACTIONS: 'Transactions',
  ACCOUNT_TYPES: 'AccountTypes',
  CATEGORIES: 'Categories',
  ACCOUNT_MASTER: 'AccountMaster',
  MONTHLY_BALANCES: 'MonthlyBalances',
  BUDGETS: 'Budgets',
  SAVINGS_GOALS: 'SavingsGoals',
  LOANS: 'Loans',
  NET_WORTH_HISTORY: 'NetWorthHistory',
  MANUAL_REMINDERS: 'Reminders',
  USERS: 'Users',
  OTPS: 'OTPs',
  TAGS: 'Tags',
  ADVANCES: 'Advances',
  INVESTMENTS: 'Investments',
  IMPORT_HISTORY: 'ImportHistory',
  CATEGORIZATION_RULES: 'CategorizationRules',
  PROPERTIES: 'Properties',
  PROPERTY_UNITS: 'PropertyUnits',
  ELECTRICITY_READINGS: 'ElectricityReadings',
  RENT_RECORDS: 'RentRecords',
  RECURRING_TRANSACTIONS: 'RecurringTransactions',
  ASSETS: 'Assets',
  LIABILITIES: 'Liabilities'
};

const CACHE_KEYS = [
  'accounts', 'accounts_v2', 'accountTypes', 'categories', 'accountMaster',
  'dashboardData', 'budgets', 'savingsGoals', 'loans', 'advances',
  'manualReminders', 'netWorthHistory', 'initialAppData',
  'transactionSummary', 'categoryBreakdown', 'recentTransactions',
  'rentRecords'
];

const DEFAULT_ACCOUNT_TYPES = [
  ['ACT-0001', 'Savings Account'],
  ['ACT-0002', 'Salary Account'],
  ['ACT-0003', 'Current Account'],
  ['ACT-0004', 'Fixed Deposit'],
  ['ACT-0005', 'Investment'],
  ['ACT-0006', 'SIP Investment'],
  ['ACT-0007', 'Mutual Fund'],
  ['ACT-0008', 'Gold Investment'],
  ['ACT-0009', 'Credit Card'],
  ['ACT-0010', 'Loan (Udhar)'],
  ['ACT-0011', 'Wallet'],
  ['ACT-0012', 'Cash']
];

const DEFAULT_CATEGORIES = [
  ['CAT-0001', 'Salary', 'Income'],
  ['CAT-0002', 'Freelance', 'Income'],
  ['CAT-0003', 'Interest', 'Income'],
  ['CAT-0004', 'Dividend', 'Income'],
  ['CAT-0005', 'Rental Income', 'Income'],
  ['CAT-0006', 'Gift Received', 'Income'],
  ['CAT-0007', 'Refund', 'Income'],
  ['CAT-0008', 'Other Income', 'Income'],
  ['CAT-0009', 'Food & Dining', 'Expense'],
  ['CAT-0010', 'Groceries', 'Expense'],
  ['CAT-0011', 'Transport', 'Expense'],
  ['CAT-0012', 'Fuel', 'Expense'],
  ['CAT-0013', 'Shopping', 'Expense'],
  ['CAT-0014', 'Entertainment', 'Expense'],
  ['CAT-0015', 'Bills & Utilities', 'Expense'],
  ['CAT-0016', 'Rent', 'Expense'],
  ['CAT-0017', 'Health & Medical', 'Expense'],
  ['CAT-0018', 'Education', 'Expense'],
  ['CAT-0019', 'Insurance', 'Expense'],
  ['CAT-0020', 'Travel', 'Expense'],
  ['CAT-0021', 'Personal Care', 'Expense'],
  ['CAT-0022', 'Charity', 'Expense'],
  ['CAT-0023', 'EMI Payment', 'Expense'],
  ['CAT-0024', 'Subscriptions', 'Expense'],
  ['CAT-0025', 'Miscellaneous', 'Expense'],
  ['CAT-0026', 'Account Transfer', 'Transfer'],
  ['CAT-0027', 'Investment Transfer', 'Transfer'],
  ['CAT-0028', 'External Transfer', 'Transfer'],
  ['CAT-0029', 'Wallet Top-up', 'Transfer'],
  ['CAT-0030', 'Loan / Udhar Transfer', 'Transfer']
];

const LIABILITY_CATEGORIES = ['EMI Payment', 'Loan Repayment', 'Credit Card Bill', 'Loan Disbursement', 'Loan Interest', 'Principal Repayment', 'EMI', 'Loan', 'Debt', 'Mortgage', 'Credit Card Payment', 'Borrowed Repayment'];
const INVESTMENT_CATEGORIES = ['Mutual Funds', 'Stocks', 'Fixed Deposit', 'Gold', 'Crypto', 'PF', 'PPF', 'NPS', 'Investment', 'SIP', 'Savings Goal', 'FD', 'RD'];

/**
 * Checks if a category or transaction description represents a Liability/Debt/EMI item.
 */
function isLiabilityCategory(category, description) {
  const cat = (category || '').toLowerCase().trim();
  const desc = (description || '').toLowerCase().trim();
  if (!cat && !desc) return false;

  for (let i = 0; i < LIABILITY_CATEGORIES.length; i++) {
    if (cat === LIABILITY_CATEGORIES[i].toLowerCase()) return true;
  }

  const debtKeywords = ['emi', 'loan', 'credit card bill', 'credit card payment', 'debt', 'mortgage', 'repayment', 'principal repayment', 'loan interest'];
  for (let i = 0; i < debtKeywords.length; i++) {
    const kw = debtKeywords[i];
    if (cat.indexOf(kw) !== -1 || desc.indexOf(kw) !== -1) return true;
  }
  return false;
}

/**
 * Checks if a category or transaction description represents an Investment item.
 */
function isInvestmentCategory(category, description) {
  const cat = (category || '').toLowerCase().trim();
  const desc = (description || '').toLowerCase().trim();
  if (!cat && !desc) return false;

  for (let i = 0; i < INVESTMENT_CATEGORIES.length; i++) {
    if (cat === INVESTMENT_CATEGORIES[i].toLowerCase()) return true;
  }

  const invKeywords = ['mutual fund', 'stock', 'fixed deposit', 'gold', 'crypto', 'ppf', 'nps', 'investment', 'sip', 'savings goal'];
  for (let i = 0; i < invKeywords.length; i++) {
    const kw = invKeywords[i];
    if (cat.indexOf(kw) !== -1 || desc.indexOf(kw) !== -1) return true;
  }
  return false;
}

/**
 * Checks if a transaction represents an Opening Balance, Carryover, or Initial deposit entry.
 */
function isOpeningBalanceTx(category, description) {
  const cat = (category || '').toLowerCase().trim();
  const desc = (description || '').toLowerCase().trim();
  if (!cat && !desc) return false;

  const obKeywords = ['opening balance', 'initial balance', 'starting balance', 'balance adjustment', 'opening bal', 'previous balance', 'balance carryover'];
  for (let i = 0; i < obKeywords.length; i++) {
    const kw = obKeywords[i];
    if (cat.indexOf(kw) !== -1 || desc.indexOf(kw) !== -1) return true;
  }
  return false;
}


const DEFAULT_ACCOUNT_MASTER = [
  ['HDFC Savings', 'Savings Account'],
  ['SBI Savings', 'Savings Account'],
  ['ICICI Savings', 'Savings Account'],
  ['Axis Savings', 'Savings Account'],
  ['HDFC Current', 'Current Account'],
  ['SBI FD', 'Fixed Deposit'],
  ['Zerodha', 'Investment'],
  ['Groww SIP', 'SIP Investment'],
  ['Coin MF', 'Mutual Fund'],
  ['Gold Bonds', 'Gold Investment'],
  ['HDFC Credit Card', 'Credit Card'],
  ['ICICI Credit Card', 'Credit Card'],
  ['Home Loan', 'Loan'],
  ['Car Loan', 'Loan'],
  ['Paytm Wallet', 'Wallet']
];


// ========================================================================
//  SETUP & INITIALIZATION
// ========================================================================

/**
 * Serves the web app HTML.
 * @returns {HtmlOutput} The HTML page for the web app.
 */
function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.api === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'SmartDash GAS API Online' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (e && e.parameter && e.parameter.api === 'call' && e.parameter.payload) {
      const req = JSON.parse(e.parameter.payload);
      return _dispatchApiCall(req);
    }
    const template = HtmlService.createTemplateFromFile('Index');
    return template.evaluate()
      .setTitle('SmartDash Finance — By Rajendra')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .setFaviconUrl('https://lh3.googleusercontent.com/d/1FXVe1ep5sQYsKEZaBq7e4sRvOfH0CPq4=s220?authuser=0.ico');
  } catch (e) {
    Logger.log('Error in doGet: ' + e.message);
    return HtmlService.createHtmlOutput('<h1>Error loading SmartDash</h1><p>' + e.message + '</p>');
  }
}

let CURRENT_API_USER_EMAIL = '';

function _dispatchApiCall(req) {
  try {
    const fnName = String((req && req.fn) || '').trim();
    const args = (req && Array.isArray(req.args)) ? req.args : [];

    if (fnName === 'ping') {
      return ContentService.createTextOutput(JSON.stringify({ ok: true, result: 'pong' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const publicFns = {
      ping: 1,
      loginUser: 1,
      loginAndGetInitialData: 1,
      registerUser: 1,
      initiatePasswordReset: 1,
      verifyPasswordResetOTP: 1,
      resetPasswordWithOTP: 1,
      resetPasswordWithOtp: 1
    };

    const blocked = { doGet: 1, doPost: 1, include: 1, onOpen: 1, setupAllSheets: 1, _createOrResetSheet: 1 };
    if (!fnName || blocked[fnName] || fnName.charAt(0) === '_') {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Function not allowed: ' + fnName }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (!publicFns[fnName]) {
      const token = String((req && req.token) || '').trim();
      const sessionEmail = _getSessionEmail(token);
      if (!token || !sessionEmail) {
        return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized: Please login first.' }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      CURRENT_API_USER_EMAIL = sessionEmail;
    }

    const globalObj = (typeof globalThis !== 'undefined') ? globalThis : this;
    const targetFn = globalObj[fnName];
    if (typeof targetFn !== 'function') {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown function: ' + fnName }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const result = targetFn.apply(null, args);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, result: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * JSON API endpoint for external hosting (e.g. GitHub Pages).
 * Dispatches google.script.run calls sent as POST { fn, args }.
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const req = JSON.parse(raw);
    return _dispatchApiCall(req);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Standard GAS include helper for templated HTML.
 * @param {string} filename - The name of the HTML file to include.
 * @returns {string} The raw HTML content of the file.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Adds a custom menu to the spreadsheet when opened.
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('💰 SmartDash Finance')
      .addItem('Setup All Sheets', 'setupAllSheets')
      .addItem('Add Sample Data', 'addSampleData')
      .addItem('Migrate IDs to Sequential Format', 'migrateToSequentialIds')
      .addItem('Set Web App URL', 'setWebAppUrlPrompt')
      .addItem('Get Web App URL', 'showWebAppUrl')
      .addItem('Open App', 'openApp')
      .addItem('Install Daily Automation Trigger', 'installDailyTrigger')
      .addItem('Clear All Data', 'clearAllDataServer')
      .addToUi();
  } catch (e) {
    Logger.log('Error in onOpen: ' + e.message);
  }
}

/**
 * Shows the Web App URL in an alert dialog.
 */
function showWebAppUrl() {
  try {
    const result = getWebAppUrl();
    if (result.success) {
      SpreadsheetApp.getUi().alert('Web App URL:\n\n' + result.url);
    } else {
      SpreadsheetApp.getUi().alert('Could not retrieve Web App URL. Please deploy the app first.');
    }
  } catch (e) {
    SpreadsheetApp.getUi().alert('Error: ' + e.message);
  }
}

/**
 * Opens the web app in a new browser window via a dialog.
 * Includes a fallback button and troubleshooting info for common Google Apps Script errors.
 */
function openApp() {
  try {
    const result = getWebAppUrl();
    if (result.success && result.url) {
      const url = result.url;
      const htmlContent = `
        <div style="font-family: Arial, sans-serif; text-align: center; padding: 15px;">
          <p style="margin-bottom: 15px; color: #333;">
            Click below to open SmartDash:
          </p>
          <a href="${url}" target="_blank" onclick="google.script.host.close()" 
             style="display: inline-block; padding: 10px 20px; background-color: #1a73e8; color: white; text-decoration: none; border-radius: 4px; font-weight: bold; margin-bottom: 15px;">
            Open SmartDash
          </a>
          <div style="font-size: 11px; color: #666; text-align: left; background: #f1f3f4; padding: 10px; border-radius: 4px; line-height: 1.4;">
            <strong>Seeing a "Page Not Found" error?</strong><br>
            1. You must deploy the app first: <em>Deploy > New deployment > Web app</em>.<br>
            2. <strong>Multiple Accounts:</strong> If you are logged into multiple Google accounts, open this spreadsheet in an <strong>Incognito/Private window</strong> to avoid Google's account routing bug.
          </div>
        </div>
        <script>
          var newWin = window.open("${url}", "_blank");
          if (newWin) {
            setTimeout(function() { google.script.host.close(); }, 1500);
          }
        </script>
      `;
      const html = HtmlService.createHtmlOutput(htmlContent)
        .setWidth(380)
        .setHeight(240);
      SpreadsheetApp.getUi().showModalDialog(html, 'Opening SmartDash...');
    } else {
      SpreadsheetApp.getUi().alert('Please deploy the web app first.\\n\\nGo to Deploy > New deployment > Select "Web app".');
    }
  } catch (e) {
    Logger.log('Error in openApp: ' + e.message);
    SpreadsheetApp.getUi().alert('Error: ' + e.message);
  }
}

/**
 * Creates or recreates ALL required sheets with headers and default data.
 */
function setupAllSheets() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // --- Accounts ---
    _createOrResetSheet(ss, SHEET_NAMES.ACCOUNTS, [
      'AccountID', 'AccountName', 'AccountType', 'OpeningBalance',
      'CurrentBalance', 'Currency', 'CreatedDate', 'Status', 'UserEmail', 'OpeningBalanceLocked'
    ]);

    // --- Transactions ---
    _createOrResetSheet(ss, SHEET_NAMES.TRANSACTIONS, [
      'TransactionID', 'AccountID', 'Date', 'Type', 'Category',
      'Amount', 'Description', 'Balance', 'ToAccountID', 'ToExternal', 'TransferType', 'AttachmentURL', 'UserEmail', 'ParentTransactionID', 'Tags',
      'SubCategory', 'Vendor', 'PaymentMethod', 'GST', 'Tax'
    ]);

    // --- AccountTypes ---
    const atSheet = _createOrResetSheet(ss, SHEET_NAMES.ACCOUNT_TYPES, ['TypeID', 'TypeName']);
    if (DEFAULT_ACCOUNT_TYPES.length > 0) {
      atSheet.getRange(2, 1, DEFAULT_ACCOUNT_TYPES.length, 2).setValues(DEFAULT_ACCOUNT_TYPES);
    }

    // --- Categories ---
    const catSheet = _createOrResetSheet(ss, SHEET_NAMES.CATEGORIES, ['CategoryID', 'CategoryName', 'Type']);
    if (DEFAULT_CATEGORIES.length > 0) {
      catSheet.getRange(2, 1, DEFAULT_CATEGORIES.length, 3).setValues(DEFAULT_CATEGORIES);
    }

    // --- AccountMaster ---
    const amSheet = _createOrResetSheet(ss, SHEET_NAMES.ACCOUNT_MASTER, ['AccountName', 'SuggestedType']);
    if (DEFAULT_ACCOUNT_MASTER.length > 0) {
      amSheet.getRange(2, 1, DEFAULT_ACCOUNT_MASTER.length, 2).setValues(DEFAULT_ACCOUNT_MASTER);
    }

    // --- MonthlyBalances ---
    _createOrResetSheet(ss, SHEET_NAMES.MONTHLY_BALANCES, [
      'AccountID', 'AccountName', 'Month', 'OpeningBalance',
      'ClosingBalance', 'NetChange', 'GrowthPercent', 'UpdatedDate'
    ]);

    // --- Budgets ---
    _createOrResetSheet(ss, SHEET_NAMES.BUDGETS, [
      'BudgetID', 'Category', 'MonthlyLimit', 'Month',
      'Spent', 'Remaining', 'Status', 'RolloverEnabled', 'CreatedDate', 'UserEmail'
    ]);

    // --- SavingsGoals ---
    _createOrResetSheet(ss, SHEET_NAMES.SAVINGS_GOALS, [
      'GoalID', 'GoalName', 'TargetAmount', 'CurrentAmount',
      'LinkedAccountID', 'Deadline', 'Priority', 'Status', 'CreatedDate', 'Icon'
    ]);

    // --- Loans ---
    _createOrResetSheet(ss, SHEET_NAMES.LOANS, [
      'LoanID', 'LoanName', 'LinkedAccountID', 'Principal',
      'InterestRate', 'Tenure', 'EMIAmount', 'StartDate',
      'RemainingBalance', 'TotalPaid', 'TotalInterestPaid', 'Status'
    ]);

    // --- Advances ---
    _createOrResetSheet(ss, SHEET_NAMES.ADVANCES, [
      'AdvanceID', 'PersonName', 'Type', 'InitialAmount',
      'OutstandingBalance', 'StartDate', 'DueDate', 'LinkedAccountID',
      'Status', 'Notes'
    ]);

    // --- NetWorthHistory ---
    _createOrResetSheet(ss, SHEET_NAMES.NET_WORTH_HISTORY, [
      'SnapshotDate', 'TotalAssets', 'TotalLiabilities',
      'NetWorth', 'MonthlyChange', 'GrowthPercent'
    ]);

    // --- Manual Reminders ---
    _createOrResetSheet(ss, SHEET_NAMES.MANUAL_REMINDERS, [
      'ReminderID', 'Title', 'Date', 'Time', 'Repeat',
      'RemindBeforeDays', 'Notes', 'Status', 'CreatedAt', 'UserEmail'
    ]);

    // --- Users ---
    _createOrResetSheet(ss, SHEET_NAMES.USERS, [
      'Email', 'PasswordHash', 'CreatedDate', 'FinancialYear', 'Currency', 'Theme', 'Language', 'ProfilePicture', 'Name'
    ]);

    // --- OTPs ---
    _createOrResetSheet(ss, SHEET_NAMES.OTPS, [
      'Email', 'OTP', 'Purpose', 'ExpiresAt'
    ]);


    
    _createOrResetSheet(ss, SHEET_NAMES.TAGS, [
      'TagID', 'TagName', 'Color'
    ]);
    
    _createOrResetSheet(ss, SHEET_NAMES.INVESTMENTS, [
      'InvestmentID', 'Name', 'InvestmentType', 'InvestedAmount', 'CurrentValue', 'ProfitLoss', 'Date', 'Notes', 'LinkedAccountID'
    ]);
    
    _createOrResetSheet(ss, SHEET_NAMES.IMPORT_HISTORY, [
      'ImportID', 'FileName', 'ImportDate', 'RecordsAdded', 'Status'
    ]);
    
    _createOrResetSheet(ss, SHEET_NAMES.CATEGORIZATION_RULES, [
      'RuleID', 'MatchPattern', 'SuggestedCategory'
    ]);

    // --- Assets ---
    _createOrResetSheet(ss, SHEET_NAMES.ASSETS, [
      'AssetID', 'AssetName', 'AssetType', 'PurchaseValue', 'CurrentValue',
      'Depreciation', 'Location', 'Owner', 'PurchaseDate', 'UserEmail'
    ]);

    // --- Liabilities ---
    _createOrResetSheet(ss, SHEET_NAMES.LIABILITIES, [
      'LiabilityID', 'LiabilityName', 'LiabilityType', 'TotalAmount', 'RemainingAmount',
      'EMIAmount', 'InterestRate', 'StartDate', 'DueDate', 'UserEmail', 'Notes'
    ]);

    // --- Recurring Transactions ---
    _createOrResetSheet(ss, SHEET_NAMES.RECURRING_TRANSACTIONS, [
      'TransactionID', 'AccountID', 'Amount', 'Type', 'Category', 'Description',
      'Frequency', 'NextDueDate', 'AutoPost', 'Status', 'CreatedAt', 'LinkedInvestmentID', 'ToAccountID'
    ]);

    // --- Properties ---
    _createOrResetSheet(ss, SHEET_NAMES.PROPERTIES, [
      'PropertyID', 'PropertyName', 'PropertyType', 'PropertyAddress', 'TotalFloors',
      'PropertyTax', 'Maintenance', 'Repairs', 'WaterCharges', 'SocietyCharges', 'Insurance', 'OtherExpenses', 'UserEmail'
    ]);

    // --- Property Units ---
    _createOrResetSheet(ss, SHEET_NAMES.PROPERTY_UNITS, [
      'UnitID', 'PropertyID', 'FloorName', 'UnitName', 'Status',
      'TenantPhoto', 'TenantName', 'FathersName', 'TenantMobile', 'AltMobile', 'Email', 'AadhaarNo', 'PANNo', 'Occupation', 'CompanyName',
      'AadhaarFront', 'AadhaarBack', 'PAN', 'Agreement', 'PoliceVerification', 'OtherDocuments',
      'MoveInDate', 'AgreementStartDate', 'AgreementEndDate', 'RentDueDate', 'AdditionalNotes',
      'MonthlyRent', 'SecurityDeposit', 'MaintenanceCharges', 'ParkingCharges', 'WaterCharges',
      'PerUnitRate', 'InitialMeterReading', 'InitialMeterPhoto',
      'LateFee', 'AdvanceRent', 'NoticePeriod', 'MeterNumber', 'OtherCharges', 'Discounts'
    ]);

    // --- Rent Records (Unified Monthly Rent, Electricity & Dues) ---
    _createOrResetSheet(ss, SHEET_NAMES.RENT_RECORDS, RENT_RECORDS_HEADERS);

    invalidateAllCaches();
    SpreadsheetApp.getUi().alert('✅ All sheets have been set up successfully!');
  } catch (e) {
    Logger.log('Error in setupAllSheets: ' + e.message);
    SpreadsheetApp.getUi().alert('❌ Error setting up sheets: ' + e.message);
  }
}

/**
 * Creates or resets a sheet with given headers.
 * @param {Spreadsheet} ss - The active spreadsheet.
 * @param {string} sheetName - Name of the sheet.
 * @param {string[]} headers - Array of header strings.
 * @returns {Sheet} The created or reset sheet.
 * @private
 */
function _createOrResetSheet(ss, sheetName, headers) {
  let sheet = ss.getSheetByName(sheetName);
  if (sheet) {
    sheet.clear();
  } else {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.appendRow(headers);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f3f4f6');
  sheet.setFrozenRows(1);
  return sheet;
}

/**
 * Patches missing headers for existing sheets without clearing data.
 */
function fixMissingHeaders() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Fix PropertyUnits
  const puSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
  if (puSheet) {
    const puHeaders = [
      'UnitID', 'PropertyID', 'UnitName', 'UsageType', 'TenantName', 'TenantMobile', 
      'MonthlyRent', 'SecurityDeposit', 'RentStartDate', 'RentDueDate', 'AdditionalNotes', 
      'AadhaarFront', 'AadhaarBack', 'PAN', 'Agreement', 'PerUnitRate', 'InitialMeterReading', 'InitialMeterPhoto'
    ];
    puSheet.getRange(1, 1, 1, puHeaders.length).setValues([puHeaders]);
    puSheet.getRange(1, 1, 1, puHeaders.length).setFontWeight('bold').setBackground('#f3f4f6');
  }
  
  // Fix Manual Reminders
  const mrSheet = ss.getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
  if (mrSheet) {
    const mrHeaders = [
      'ReminderID', 'Title', 'Date', 'Time', 'Repeat',
      'RemindBeforeDays', 'Notes', 'Status', 'CreatedAt', 'UserEmail'
    ];
    mrSheet.getRange(1, 1, 1, mrHeaders.length).setValues([mrHeaders]);
    mrSheet.getRange(1, 1, 1, mrHeaders.length).setFontWeight('bold').setBackground('#f3f4f6');
  }
}


// ========================================================================
//  CACHE LAYER
// ========================================================================

/**
 * Retrieves data from cache or executes the fetch function and caches the result.
 * @param {string} key - Cache key identifier.
 * @param {Function} fetchFunction - Function to call if cache misses.
 * @param {number} [ttlSeconds=120] - Time-to-live for the cache entry in seconds.
 * @returns {*} The cached or freshly fetched data.
 */
/**
 * Tracks dynamic cache keys to allow complete invalidation.
 * @param {string} key - The cache key to track.
 */
function trackCacheKey(key) {
  try {
    // Only track keys that are not already in static CACHE_KEYS
    if (CACHE_KEYS.indexOf(key) !== -1 || key === 'tracked_cache_keys') return;

    const cache = CacheService.getUserCache();
    const tracked = cache.get('tracked_cache_keys');
    const keysList = tracked ? JSON.parse(tracked) : [];
    if (keysList.indexOf(key) === -1) {
      keysList.push(key);
      cache.put('tracked_cache_keys', JSON.stringify(keysList), 21600); // 6 hours expiration
    }
  } catch (e) {
    Logger.log('Error tracking cache key ' + key + ': ' + e.message);
  }
}

/**
 * Safely retrieves cached data, or calls fetchFunction on miss.
 * @param {string} key - The cache key.
 * @param {Function} fetchFunction - Function to call if cache misses.
 * @param {number} [ttlSeconds=120] - Time-to-live for the cache entry in seconds.
 * @param {boolean} [forceRefresh=false] - If true, bypasses cache read and forces a new fetch.
 * @returns {*} The cached or freshly fetched data.
 */
function getCachedData(key, fetchFunction, ttlSeconds, forceRefresh) {
  try {
    ttlSeconds = ttlSeconds || 120;
    const cache = CacheService.getUserCache();
    
    // Track dynamic cache keys
    trackCacheKey(key);

    if (!forceRefresh) {
      const cached = cache.get(key);

      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed !== null && parsed !== undefined) {
            
            return parsed;
          }
        } catch (parseErr) {
          // If parse fails, treat as cache miss
          Logger.log('Cache parse error for key ' + key + ': ' + parseErr.message);
        }
      }
    }

    const data = fetchFunction();
    try {
      const serialized = JSON.stringify(data);
      // CacheService has a 100KB limit per entry
      if (serialized.length < 100000) {
        cache.put(key, serialized, ttlSeconds);
      }
    } catch (cacheErr) {
      Logger.log('Cache put error for key ' + key + ': ' + cacheErr.message);
    }
    return data;
  } catch (e) {
    Logger.log('getCachedData error: ' + e.message);
    // Fallback: just call the function directly
    return fetchFunction();
  }
}

/**
 * Invalidates all known cache keys.
 */
function invalidateAllCaches() {
  try {
    SpreadsheetApp.flush();
    const cache = CacheService.getUserCache();
    
    // Remove static cache keys
    cache.removeAll(CACHE_KEYS);
    
    // Remove user-specific rent and property caches
    try {
      const userEmail = getActiveUserEmail();
      cache.remove('rentRecords_' + userEmail);
      cache.remove('electricityReadings_' + userEmail);
      cache.remove('propertyUnits_' + userEmail);
      cache.remove('properties_' + userEmail);
    } catch (ueErr) {}

    // Remove tracked dynamic cache keys
    const tracked = cache.get('tracked_cache_keys');
    if (tracked) {
      try {
        const keysList = JSON.parse(tracked);
        if (keysList && keysList.length > 0) {
          // CacheService.removeAll has a limit of 250 keys. Chunk them.
          for (let i = 0; i < keysList.length; i += 250) {
            cache.removeAll(keysList.slice(i, i + 250));
          }
        }
      } catch (parseErr) {
        Logger.log('Error parsing tracked cache keys: ' + parseErr.message);
      }
      cache.remove('tracked_cache_keys');
    }
  } catch (e) {
    Logger.log('Error invalidating caches: ' + e.message);
  }
}


// ========================================================================
//  BATCH DATA LOADING
// ========================================================================

/**
 * Returns a single object containing ALL data needed for initial page load.
 * This reduces the number of round-trips between frontend and backend.
 * @returns {Object} Complete app data bundle.
 */
function getInitialAppData(startDateStr, endDateStr, groupBy, forceRefresh) {
  try {
    if (Math.random() < 0.1) cleanupDuplicateTokens();

    const cacheKey = 'initialAppData_v11_' + (startDateStr || '') + '_' + (endDateStr || '') + '_' + (groupBy || 'month');
    
    if (forceRefresh) {
      invalidateAllCaches();
    }

    const data = getCachedData(cacheKey, function () {
      const dbData = getDashboardData(startDateStr, endDateStr, groupBy, forceRefresh);
      return {
        accounts: getAccounts(),
        accountTypes: getAccountTypes(),
        accountMaster: getAccountMaster(),
        dashboardData: dbData,
        budgets: getBudgets(),
        goals: getSavingsGoals(),
        loans: getLoans(),
        advances: getAdvances(),
        manualReminders: getManualReminders(),
        properties: getProperties(),
        propertyUnits: getPropertyUnits(),
        rentRecords: getRentRecords(),
        rentPaidStatus: getRentPaidStatus(),
        allRentTransactions: getAllRentTransactions(),
        electricityReadings: getElectricityReadings(),
        categoryAverages: getCategoryAverages(),
        netWorthHistory: dbData.netWorthHistory || [],
        incomeExpenseHistory: dbData.incomeExpenseHistory || [],
        reminders: getSmartReminders(),
        availableYears: getAvailableYears(),
        allUniqueDescriptions: getAllUniqueDescriptions(),
        timestamp: formatDateTimeIST(),
        userEmail: getActiveUserEmail()
      };
    }, 120);
    
    data.categories = getCategories();
    return data;
  } catch (e) {
    Logger.log('Error in getInitialAppData: ' + e.message);
    return {
      accounts: [],
      accountTypes: [],
      categories: [],
      accountMaster: [],
      subcategoriesGrouped: {},
      dashboardData: {},
      budgets: [],
      goals: [],
      loans: [],
      advances: [],
      manualReminders: [],
      netWorthHistory: [],
      incomeExpenseHistory: [],
      timestamp: formatDateTimeIST(),
      error: e.message
    };
  }
}

/**
 * Retrieves a list of all unique descriptions from the Transactions sheet for autocomplete.
 */
function getAllUniqueDescriptions() {
  try {
    return getCachedData('all_unique_descriptions_v2', function() {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
      if (!sheet || sheet.getLastRow() < 2) return [];
      
      const data = sheet.getRange(2, 7, sheet.getLastRow() - 1, 1).getValues(); 
      const unique = [];
      const seen = {};
      
      for (let i = 0; i < data.length; i++) {
        let d = data[i][0];
        if (d !== null && d !== undefined) {
          d = String(d).trim();
          if (d && !seen[d.toLowerCase()]) {
            seen[d.toLowerCase()] = true;
            unique.push(d);
          }
        }
      }
      return unique;
    }, 600);
  } catch(e) {
    Logger.log("Error in getAllUniqueDescriptions: " + e.message);
    return [];
  }
}


// ========================================================================
//  DATA RETRIEVAL — ACCOUNTS
// ========================================================================

/**
 * Retrieves all accounts with growth calculations.
 * @returns {Object[]} Array of account objects.
 */
function getAccounts() {
  try {
    return getCachedData('accounts_v3', function () {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
      if (!sheet || sheet.getLastRow() < 2) return [];

      // Find past goal contributions to offset the balance (prevent double-counting)
      const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
      const pastDeductions = {};
      const loanEMIThisMonth = {};
      const sipThisMonth = {};
      const now = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0);
      endOfCurrentMonth.setHours(23, 59, 59, 999);

      if (txSheet && txSheet.getLastRow() >= 2) {
         const txData = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 8).getValues();
         txData.forEach(function(row) {
            const accId = safeToString(row[1]);
            const txDate = parseDateOnly(row[2]);
            const type = safeToString(row[3]);
            const category = safeToString(row[4]);
            const amount = safeToNumber(row[5]);
            const desc = safeToString(row[6]);
            
            if (type === 'Expense' && category === 'Investment Transfer' && desc.indexOf('Contribution to goal:') === 0) {
               pastDeductions[accId] = (pastDeductions[accId] || 0) + amount;
            }
            
            if (txDate && txDate.getMonth() === currentMonth && txDate.getFullYear() === currentYear) {
               if (type === 'Expense' || type === 'Transfer') {
                 // Capture potential EMIs
                 if (category === 'Loan Interest' || category === 'Loan Principal' || category === 'EMI Payment' || category === 'Account Transfer' || category.toLowerCase().indexOf('loan') > -1 || desc.toLowerCase().indexOf('emi') > -1) {
                   loanEMIThisMonth[accId] = loanEMIThisMonth[accId] || [];
                   loanEMIThisMonth[accId].push({ amount: amount, desc: desc });
                 }
                 // Capture ALL deductions for potential matching against Recurring Transactions (SIPs/Bills)
                 sipThisMonth[accId] = sipThisMonth[accId] || [];
                 sipThisMonth[accId].push({ amount: amount, desc: desc, category: category });
               }
            }
         });
      }

      // Fetch all goals to calculate reserved amounts
      const goalsSheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
      const allGoals = [];
      if (goalsSheet && goalsSheet.getLastRow() >= 2) {
         const gData = goalsSheet.getRange(2, 1, goalsSheet.getLastRow() - 1, 10).getValues();
         gData.forEach(function(row) {
           if (row[0]) {
             allGoals.push({
               id: safeToString(row[0]),
               name: safeToString(row[1]),
               targetAmount: safeToNumber(row[2]),
               currentAmount: safeToNumber(row[3]),
               linkedAccountId: safeToString(row[4])
             });
           }
         });
      }

      // Fetch all SIPs (Recurring Transactions linked to an investment)
      const recurringSheet = ss.getSheetByName(SHEET_NAMES.RECURRING_TRANSACTIONS);
      const allSIPs = [];
      if (recurringSheet && recurringSheet.getLastRow() >= 2) {
         const rData = recurringSheet.getRange(2, 1, recurringSheet.getLastRow() - 1, 12).getValues();
         rData.forEach(function(row) {
           const status = safeToString(row[9]).trim();
           const linkedInvestmentId = safeToString(row[11] || '').trim();
           // Include any active deduction (Expense/Transfer/Investment/SIP) as a Monthly Commitment
           const typeStr = safeToString(row[3]).trim();
           const isDeduction = (typeStr !== 'Income' && typeStr !== '');
           
           if (row[0] && status.toLowerCase() === 'active' && (linkedInvestmentId !== '' || isDeduction)) {
             const nextDueDate = parseDateOnly(row[7]);
             const linkedAccountId = safeToString(row[1]).trim();
             const expectedAmount = safeToNumber(row[2]);
             const sipDesc = safeToString(row[5]);
             
             let isPending = false;
             if (nextDueDate && nextDueDate.getTime() <= endOfCurrentMonth.getTime()) {
               isPending = true;
             } else if (!nextDueDate) {
               isPending = true;
             }
             
             // Check if it's already paid this month
             if (isPending && sipThisMonth[linkedAccountId]) {
               let paidThisMonth = 0;
               sipThisMonth[linkedAccountId].forEach(function(tx) {
                 // Match by description containing SIP name
                 const cleanDesc = (tx.desc || '').toString().trim().toLowerCase();
                 const cleanName = (sipDesc || '').toString().trim().toLowerCase();
                 const txCat = (tx.category || '').toString().toLowerCase();
                 
                 let matches = false;
                 if (cleanName && cleanDesc.indexOf(cleanName) !== -1) {
                   matches = true;
                 } else if (Math.abs(tx.amount - expectedAmount) < 5) {
                   // Fallback exact amount match only if category looks like an investment/recurring payment
                   if (txCat.indexOf('sip') > -1 || txCat.indexOf('invest') > -1 || cleanDesc.indexOf('sip') > -1 || cleanDesc.indexOf('apy') > -1) {
                     matches = true;
                   }
                 }
                 
                 if (matches) {
                   paidThisMonth += tx.amount;
                 }
               });
               if (paidThisMonth >= expectedAmount * 0.95) {
                 isPending = false;
               }
             }

             allSIPs.push({
               id: safeToString(row[0]),
               linkedAccountId: linkedAccountId,
               amount: expectedAmount,
               description: sipDesc,
               frequency: safeToString(row[6]),
               linkedInvestmentId: linkedInvestmentId,
               type: 'SIP',
               status: isPending ? 'Pending' : 'Paid'
             });
           }
         });
      }

      // Fetch all Loans to get Monthly EMIs
      const loansSheet = ss.getSheetByName(SHEET_NAMES.LOANS);
      const allLoans = [];
      if (loansSheet && loansSheet.getLastRow() >= 2) {
         const lData = loansSheet.getRange(2, 1, loansSheet.getLastRow() - 1, 12).getValues();
         lData.forEach(function(row) {
           const id = safeToString(row[0]);
           const name = safeToString(row[1]);
           const linkedAccountId = safeToString(row[2]);
           const principal = safeToNumber(row[3]);
           const interestRate = safeToNumber(row[4]);
           const tenure = safeToNumber(row[5]);
           let emiAmount = safeToNumber(row[6]);
           const status = safeToString(row[11]);
           
           if (id && status === 'Active' && linkedAccountId !== '') {
             if ((emiAmount === 0 || isNaN(emiAmount)) && principal > 0 && interestRate > 0 && tenure > 0) {
               emiAmount = _calculateEMI(principal, interestRate, tenure);
             }
             
             let paidThisMonth = 0;
             if (loanEMIThisMonth[linkedAccountId]) {
               loanEMIThisMonth[linkedAccountId].forEach(function(tx) {
                 // Match if description contains loan name, OR if the amount matches the EMI amount closely
                 const cleanDesc = (tx.desc || '').toString().trim().toLowerCase();
                 const cleanName = (name || '').toString().trim().toLowerCase();
                 
                 // Specifically handle 'loan interest' and 'loan principal' for this loan (excluding one-time prepayments/additional payments)
                 const isPrepayment = cleanDesc.indexOf('additional') > -1 || cleanDesc.indexOf('prepayment') > -1 || cleanDesc.indexOf('partial') > -1;
                 if (!isPrepayment && ((cleanName && cleanDesc.indexOf(cleanName) !== -1) || Math.abs(tx.amount - emiAmount) < 5)) {
                   paidThisMonth += tx.amount;
                 }
               });
             }
             
             let isPending = (paidThisMonth < emiAmount * 0.95);
             
             allLoans.push({
               id: id,
               linkedAccountId: linkedAccountId,
               amount: emiAmount,
               description: name + ' EMI',
               frequency: 'Monthly',
               type: 'Loan',
               status: isPending ? 'Pending' : 'Paid'
             });
           }
         });
      }

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          const id = safeToString(row[0]);
          const openingBalance = safeToNumber(row[3]);
          const sheetCurrentBalance = safeToNumber(row[4]);
          
          // True balance adds back any past deductions that were made via Transactions
          const trueCurrentBalance = sheetCurrentBalance + (pastDeductions[id] || 0);

          const linkedGoals = allGoals.filter(function(g) { return g.linkedAccountId === id; });
          const linkedSIPs = allSIPs.filter(function(s) { return s.linkedAccountId === id; });
          const linkedLoans = allLoans.filter(function(l) { return l.linkedAccountId === id; });
          const monthlyCommitments = linkedSIPs.concat(linkedLoans);
          
          let reservedAmount = linkedGoals.reduce(function(sum, g) { return sum + g.currentAmount; }, 0);
          
          // Only reserve "Pending" commitments for the current month
          reservedAmount += monthlyCommitments.reduce(function(sum, c) { 
             return c.status === 'Pending' ? sum + c.amount : sum; 
          }, 0);
          
          const availableBalance = trueCurrentBalance - reservedAmount;

          const growth = trueCurrentBalance - openingBalance;
          const growthPercentage = openingBalance !== 0
            ? ((growth / Math.abs(openingBalance)) * 100)
            : 0;

          return {
            id: id,
            name: safeToString(row[1]),
            type: safeToString(row[2]),
            openingBalance: openingBalance,
            currentBalance: trueCurrentBalance,
            reservedAmount: reservedAmount,
            availableBalance: availableBalance,
            linkedGoals: linkedGoals,
            monthlyCommitments: monthlyCommitments,
            currency: safeToString(row[5]) || 'INR',
            createdDate: parseAndSerializeDateOnly(row[6]),
            status: safeToString(row[7]) || 'Active',
            growth: Math.round(growth * 100) / 100,
            growthPercentage: Math.round(growthPercentage * 100) / 100
          };
        });
    }, 120);
  } catch (e) {
    Logger.log('Error in getAccounts: ' + e.message);
    return [];
  }
}

/**
 * Retrieves all account types.
 * @returns {Object[]} Array of {id, name} objects.
 */
function getAccountTypes() {
  try {
    return getCachedData('accountTypes', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ACCOUNT_TYPES);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          return {
            id: safeToString(row[0]),
            name: safeToString(row[1])
          };
        });
    }, 300);
  } catch (e) {
    Logger.log('Error in getAccountTypes: ' + e.message);
    return [];
  }
}

/**
 * Retrieves the account master list (suggested accounts).
 * @returns {Object[]} Array of {name, suggestedType} objects.
 */
function getAccountMaster() {
  try {
    return getCachedData('accountMaster', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ACCOUNT_MASTER);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          return {
            name: safeToString(row[0]),
            suggestedType: safeToString(row[1])
          };
        });
    }, 300);
  } catch (e) {
    Logger.log('Error in getAccountMaster: ' + e.message);
    return [];
  }
}

/**
 * Retrieves categories, optionally filtered by type.
 * @param {string} [type] - Optional filter: 'Income', 'Expense', or 'Transfer'.
 * @returns {Object[]} Array of {id, name, type} objects.
 */
function getCategories(type) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.CATEGORIES);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
    const allCategories = data
      .filter(function (row) { return row[0] !== '' && row[0] !== null; })
      .map(function (row) {
        return {
          id: safeToString(row[0]),
          name: safeToString(row[1]),
          type: safeToString(row[2])
        };
      });

    if (type) {
      return allCategories.filter(function (cat) {
        return cat.type.toLowerCase() === type.toLowerCase();
      });
    }
    return allCategories;
  } catch (e) {
    Logger.log('Error in getCategories: ' + e.message);
    return [];
  }
}


// ========================================================================
//  DATA RETRIEVAL — DASHBOARD
// ========================================================================

/**
 * Aggregates all dashboard data into a single response.
 * @returns {Object} Dashboard data including totals, recent transactions, breakdowns.
 */
function getDashboardData(startDateStr, endDateStr, groupBy, forceRefresh) {
  try {
    const cacheKey = 'dashboardData_v4_' + (startDateStr || '') + '_' + (endDateStr || '') + '_' + (groupBy || 'month');
    return getCachedData(cacheKey, function () {
      const accounts = getAccounts();
      const advances = getAdvances();
      const investments = getInvestments();
      const loans = getLoans();
      const savingsGoals = getSavingsGoals();

      // Calculate totals
      let totalSavings = 0;
      let totalInvestments = 0;
      let totalLiabilities = 0;
      let totalLent = 0;

      const investmentTypes = ['Fixed Deposit', 'FD', 'Investment', 'SIP Investment', 'Mutual Fund', 'Gold Investment', 'PPF', 'NPS', 'APY', 'Atal Pension Yojana', 'Stocks', 'Crypto', 'Bonds'];
      const liabilityTypes = ['Credit Card', 'Loan', 'Borrowing'];
      const processedInvestmentAccountIds = {};
      const processedLoanAccountIds = {};

      // 1. Process Accounts (Separate Liquid Savings from Investments & Liabilities)
      accounts.forEach(function (acc) {
        if (acc.status === 'Inactive') return;
        const aType = safeToString(acc.type);
        const aName = safeToString(acc.name).toLowerCase();
        const bal = safeToNumber(acc.currentBalance);

        if (liabilityTypes.indexOf(aType) >= 0) {
          totalLiabilities += Math.abs(bal);
          processedLoanAccountIds[safeToString(acc.id)] = true;
        } else if (investmentTypes.indexOf(aType) >= 0 || aName.indexOf('fd') !== -1 || aName.indexOf('apy') !== -1 || aName.indexOf('sip') !== -1 || aName.indexOf('mutual fund') !== -1 || aName.indexOf('zerodha') !== -1 || aName.indexOf('groww') !== -1) {
          totalInvestments += bal;
          processedInvestmentAccountIds[safeToString(acc.id)] = true;
        } else {
          totalSavings += bal;
        }
      });

      // 2. Process Investments table (Include items whose linked account is not already counted)
      investments.forEach(function (inv) {
        const linkedId = safeToString(inv.LinkedAccountID);
        if (!linkedId || !processedInvestmentAccountIds[linkedId]) {
          totalInvestments += safeToNumber(inv.CurrentValue || inv.InvestedAmount);
        }
      });

      // 3. Process Advances (Lent vs Borrowed)
      advances.forEach(function (adv) {
        if (adv.status === 'Active') {
          if (adv.type === 'Lent') {
            totalLent += safeToNumber(adv.outstandingBalance);
          } else if (adv.type === 'Borrowed') {
            totalLiabilities += safeToNumber(adv.outstandingBalance);
          }
        }
      });

      // 4. Process Loans
      loans.forEach(function (loan) {
        if (loan.status === 'Active') {
          const linkedId = safeToString(loan.linkedAccountId);
          if (!linkedId || !processedLoanAccountIds[linkedId]) {
            totalLiabilities += safeToNumber(loan.remainingBalance);
          }
        }
      });

      // 5. Include active savings goals if not already in an account
      savingsGoals.forEach(function (goal) {
        if (goal.status === 'Active' && goal.currentAmount > 0 && !goal.linkedAccountId) {
          totalSavings += safeToNumber(goal.currentAmount);
        }
      });

      // Total Assets & Net Worth
      const totalAssets = totalSavings + totalInvestments + totalLent;
      const netWorth = totalAssets - totalLiabilities;

      // Monthly change from net worth history
      let monthlyChange = 0;
      try {
        const nwSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.NET_WORTH_HISTORY);
        if (nwSheet && nwSheet.getLastRow() >= 2) {
          const nwData = nwSheet.getRange(2, 1, nwSheet.getLastRow() - 1, 4).getValues();
          if (nwData.length >= 2) {
            const lastNW = safeToNumber(nwData[nwData.length - 1][3]);
            const prevNW = safeToNumber(nwData[nwData.length - 2][3]);
            monthlyChange = netWorth - prevNW;
          } else if (nwData.length === 1) {
            monthlyChange = netWorth - safeToNumber(nwData[0][3]);
          }
        }
      } catch (nwErr) {
        Logger.log('Net worth history read error: ' + nwErr.message);
      }

      // Retrieve all transactions for the dashboard within the specified period
      const recentTransactions = (function(startStr, endStr) {
        try {
          const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
          if (!sheet || sheet.getLastRow() < 2) return [];
          
          const dta = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
          const curr = new Date();
          const st = startStr ? parseDateOnly(startStr) : new Date(curr.getFullYear(), curr.getMonth(), 1);
          const en = endStr ? parseDateOnly(endStr) : new Date(curr.getFullYear(), curr.getMonth() + 1, 0);
          
          let txs = [];
          for (let i = 0; i < dta.length; i++) {
            const row = dta[i];
            if (!row[0]) continue;
            const txDate = parseDateOnly(row[2]);
            if (!txDate || txDate < st || txDate > en) continue;
            
            txs.push({
              _index: i,
              id: safeToString(row[0]),
              accountId: safeToString(row[1]),
              date: parseAndSerializeDateOnly(row[2]),
              type: safeToString(row[3]),
              category: safeToString(row[4]),
              amount: safeToNumber(row[5]),
              description: safeToString(row[6]),
              balance: safeToNumber(row[7]),
              toAccountId: safeToString(row[8]),
              toExternal: safeToString(row[9]),
              transferType: safeToString(row[10]),
              attachmentUrl: safeToString(row[11])
            });
          }
          // Sort descending
          txs.sort(function(a, b) {
            const timeA = (parseDateOnly(a.date) || new Date(0)).getTime();
            const timeB = (parseDateOnly(b.date) || new Date(0)).getTime();
            const diff = timeB - timeA;
            return diff !== 0 ? diff : (b._index - a._index);
          });
          return txs;
        } catch (e) {
          Logger.log('Error fetching dashboard transactions: ' + e.message);
          return [];
        }
      })(startDateStr, endDateStr);
      
      const categoryBreakdown = getCategoryBreakdown(startDateStr, endDateStr);
      const transactionSummary = getTransactionSummary(startDateStr, endDateStr);

      // Rolling 3-Month Window calculation ending at active/selected month
      const tz = Session.getScriptTimeZone();
      const now = new Date();
      let anchorDate = endDateStr ? parseDateOnly(endDateStr) : now;
      if (!anchorDate || isNaN(anchorDate.getTime())) anchorDate = now;

      const activeYear = anchorDate.getFullYear();
      const activeMonth = anchorDate.getMonth();
      const threeMonthStart = new Date(activeYear, activeMonth - 2, 1);
      const threeMonthEnd = new Date(activeYear, activeMonth + 1, 0);
      const threeMonthStartStr = Utilities.formatDate(threeMonthStart, tz, 'yyyy-MM-dd');
      const threeMonthEndStr = Utilities.formatDate(threeMonthEnd, tz, 'yyyy-MM-dd');

      // 1. Income vs Expense history for the 3-month window in chronological order (Aug-26, Sep-26, Oct-26)
      let incomeExpenseHistory = getIncomeVsExpenseHistory(threeMonthStartStr, threeMonthEndStr, 'month');
      if (Array.isArray(incomeExpenseHistory)) {
        incomeExpenseHistory = incomeExpenseHistory.slice().reverse();
      }

      // 2. Net Worth history for the 3-month window in chronological order (Aug-26, Sep-26, Oct-26)
      let filteredNetWorthHistory = getNetWorthHistoryFiltered(threeMonthStartStr, threeMonthEndStr, 'month', netWorth);
      if (Array.isArray(filteredNetWorthHistory) && filteredNetWorthHistory.length > 0) {
        if (filteredNetWorthHistory[0].key > filteredNetWorthHistory[filteredNetWorthHistory.length - 1].key) {
          filteredNetWorthHistory = filteredNetWorthHistory.slice().reverse();
        }
      }

      // We preserve the activeMonth variables in case any legacy component expects them, 
      // but they are ignored by the frontend now.
      const activeMonthStart = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth(), 1), tz, 'yyyy-MM-dd');
      const activeMonthEnd = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 0), tz, 'yyyy-MM-dd');
      const activeCategoryBreakdown = getCategoryBreakdown(activeMonthStart, activeMonthEnd);
      const activeTransactionSummary = getTransactionSummary(activeMonthStart, activeMonthEnd);
      const activeMonthTransactions = getRecentTransactions(90).filter(function(tx) {
        if (!tx || !tx.date) return false;
        return tx.date >= activeMonthStart && tx.date <= activeMonthEnd;
      });
      
      let accountSummaryData = [];
      let totalOpeningBalance = 0;
      let totalClosingBalance = 0;
      try {
        accountSummaryData = getAccountSummaryData(startDateStr, endDateStr) || [];
        totalOpeningBalance = accountSummaryData.reduce(function(acc, item) { return acc + safeToNumber(item.opening); }, 0);
        totalClosingBalance = accountSummaryData.reduce(function(acc, item) { return acc + safeToNumber(item.closing); }, 0);
      } catch (sumErr) {
        Logger.log('Error calculating account summary data: ' + sumErr.message);
      }

      // Retrieve absolute last 10 transactions across the entire sheet
      const last10Transactions = (function() {
        try {
          const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
          if (!sheet || sheet.getLastRow() < 2) return [];
          const dta = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
          let allTxs = [];
          for (let i = 0; i < dta.length; i++) {
            const row = dta[i];
            if (!row[0]) continue;
            allTxs.push({
              _index: i,
              id: safeToString(row[0]),
              accountId: safeToString(row[1]),
              date: parseAndSerializeDateOnly(row[2]),
              type: safeToString(row[3]),
              category: safeToString(row[4]),
              amount: safeToNumber(row[5]),
              description: safeToString(row[6]),
              balance: safeToNumber(row[7]),
              toAccountId: safeToString(row[8]),
              toExternal: safeToString(row[9]),
              transferType: safeToString(row[10]),
              attachmentUrl: safeToString(row[11])
            });
          }
          allTxs.sort(function(a, b) {
            const timeA = (parseDateOnly(a.date) || new Date(0)).getTime();
            const timeB = (parseDateOnly(b.date) || new Date(0)).getTime();
            const diff = timeB - timeA;
            return diff !== 0 ? diff : (b._index - a._index);
          });
          return allTxs.slice(0, 10);
        } catch (e) {
          Logger.log('Error fetching last 10 transactions: ' + e.message);
          return [];
        }
      })();

      return {
        success: true,
        accounts: accounts,
        investments: investments,
        totalSavings: Math.round(totalSavings * 100) / 100,
        totalInvestments: Math.round(totalInvestments * 100) / 100,
        totalAssets: Math.round(totalAssets * 100) / 100,
        totalLiabilities: Math.round(totalLiabilities * 100) / 100,
        netWorth: Math.round(netWorth * 100) / 100,
        monthlyChange: Math.round(monthlyChange * 100) / 100,
        totalOpeningBalance: Math.round(totalOpeningBalance * 100) / 100,
        totalClosingBalance: Math.round(totalClosingBalance * 100) / 100,
        accountSummary: accountSummaryData,
        last10Transactions: last10Transactions,
        recentTransactions: recentTransactions,
        categoryBreakdown: categoryBreakdown,
        transactionSummary: transactionSummary,
        activeMonthCategoryBreakdown: activeCategoryBreakdown,
        activeMonthTransactionSummary: activeTransactionSummary,
        activeMonthTransactions: activeMonthTransactions,
        incomeExpenseHistory: incomeExpenseHistory,
        netWorthHistory: filteredNetWorthHistory,
        timestamp: formatDateTimeIST()
      };
    }, 120, forceRefresh);
  } catch (e) {
    Logger.log('Error in getDashboardData: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Retrieves recent transactions within the specified number of days.
 * @param {number} [days=30] - Number of days to look back.
 * @returns {Object[]} Array of recent transaction objects (max 10).
 */
function getRecentTransactions(days) {
  try {
    days = days || 30;
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    cutoffDate.setHours(0, 0, 0, 0);

    const transactions = data
      .filter(function (row) {
        if (row[0] === '' || row[0] === null) return false;
        const txDate = parseDateOnly(row[2]);
        return txDate && txDate >= cutoffDate;
      })
      .map(function (row, idx) {
        return {
          _index: idx,
          id: safeToString(row[0]),
          accountId: safeToString(row[1]),
          date: parseAndSerializeDateOnly(row[2]),
          type: safeToString(row[3]),
          category: safeToString(row[4]),
          amount: safeToNumber(row[5]),
          description: safeToString(row[6]),
          balance: safeToNumber(row[7]),
          toAccountId: safeToString(row[8]),
          toExternal: safeToString(row[9]),
          transferType: safeToString(row[10]),
          attachmentUrl: safeToString(row[11])
        };
      })
      .sort(function (a, b) {
        const dateA = parseDateOnly(a.date) || new Date(0);
        const dateB = parseDateOnly(b.date) || new Date(0);
        const diff = dateB.getTime() - dateA.getTime();
        if (diff === 0) {
          return (b._index || 0) - (a._index || 0);
        }
        return diff;
      });

    return transactions.slice(0, 10);
  } catch (e) {
    Logger.log('Error in getRecentTransactions: ' + e.message);
    return [];
  }
}

/**
 * Returns a summary of the current month's transactions.
 * @returns {Object} Summary with income, expense, and transfer totals and counts.
 */
function getTransactionSummary(startDateStr, endDateStr) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { totalIncome: 0, totalExpenses: 0, totalTransfers: 0, incomeCount: 0, expenseCount: 0, transferCount: 0 };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const now = new Date();
    const start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), now.getMonth() + 1, 0);

    let totalIncome = 0, totalExpenses = 0, totalTransfers = 0;
    let totalInvestments = 0, totalLiabilities = 0;
    let incomeCount = 0, expenseCount = 0, transferCount = 0;

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;
      if (txDate < start || txDate > end) return;

      const type = safeToString(row[3]);
      const category = safeToString(row[4]);
      const amount = safeToNumber(row[5]);
      const description = safeToString(row[6]);

      // Ignore Opening Balance / Carryover transactions from regular monthly Income and Expenses
      if (isOpeningBalanceTx(category, description)) return;

      const isLiability = isLiabilityCategory(category, description);
      const isInvestment = isInvestmentCategory(category, description);
      const isTransfer = type === 'Transfer' || category.toLowerCase().indexOf('transfer') !== -1;

      if (isLiability) {
        totalLiabilities += amount;
      }
      if (isInvestment) {
        totalInvestments += amount;
      }
      
      // Calculate totals:
      // 1. Regular Monthly Income: Exclude transfers, investments/maturity, liabilities/borrowing, opening balance
      if (type === 'Income' && !isTransfer) {
        const catLower = category.toLowerCase();
        const descLower = description.toLowerCase();
        const isNonIncome = isInvestment || isLiability || 
          catLower.indexOf('maturity') !== -1 || catLower.indexOf('redemption') !== -1 || 
          catLower.indexOf('withdrawal') !== -1 || descLower.indexOf('fd maturity') !== -1 || 
          descLower.indexOf('redemption') !== -1 || descLower.indexOf('transfer') !== -1;

        if (!isNonIncome) {
          totalIncome += amount;
          incomeCount++;
        }
      } 
      // 2. Regular Monthly Expenses: Exclude investments (SIP/FD deposit), loan repayments/EMIs, transfers
      else if (type === 'Expense') {
        if (!isInvestment && !isLiability && !isTransfer) {
          totalExpenses += amount;
          expenseCount++;
        }
      } 
      // 3. Transfers
      else if (type === 'Transfer') {
        totalTransfers += amount;
        transferCount++;
      }
    });

    return {
      totalIncome: Math.round(totalIncome * 100) / 100,
      totalExpenses: Math.round(totalExpenses * 100) / 100,
      totalTransfers: Math.round(totalTransfers * 100) / 100,
      totalInvestments: Math.round(totalInvestments * 100) / 100,
      totalLiabilities: Math.round(totalLiabilities * 100) / 100,
      incomeCount: incomeCount,
      expenseCount: expenseCount,
      transferCount: transferCount
    };
  } catch (e) {
    Logger.log('Error in getTransactionSummary: ' + e.message);
    return { totalIncome: 0, totalExpenses: 0, totalTransfers: 0, incomeCount: 0, expenseCount: 0, transferCount: 0 };
  }
}

/**
 * Returns a breakdown of expenses by category for the current month.
 * @returns {Object} Key-value pairs: {categoryName: totalAmount, ...}
 */
function getCategoryBreakdown(startDateStr, endDateStr) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return {};

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const now = new Date();
    const start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
    if (start) start.setHours(0, 0, 0, 0);
    if (end) end.setHours(23, 59, 59, 999);
    const breakdown = {};

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;
      txDate.setHours(12, 0, 0, 0);
      if (txDate < start || txDate > end) return;

      const type = safeToString(row[3]);
      const category = safeToString(row[4]) || 'Uncategorized';
      const description = safeToString(row[6]);
      const amount = safeToNumber(row[5]);

      const isLiability = isLiabilityCategory(category, description);

      // Only include actual Expenses
      if (type !== 'Expense') return;

      // Exclude opening balance from operational expense breakdown
      if (isOpeningBalanceTx(category, description)) return;
      // Note: We no longer exclude Investment/Liability categories so they show in the chart if logged as Expense

      let breakdownCategory = category;
      const catLow = category.toLowerCase().trim();
      
      // Check if this transaction represents a loan, EMI, or its principal/interest split
      const isLoanOrEmi = isLiabilityCategory(category, description) ||
                          catLow.includes('loan') ||
                          catLow.includes('emi') ||
                          catLow.includes('principal') ||
                          catLow.includes('interest') ||
                          catLow.includes('repayment');

      if (isLoanOrEmi) {
        // Combine both Principal Repayment and Interest Payment for the same loan
        // into a single complete "LoanName EMI" category so the full EMI is displayed together.
        let rawSource = description ? description : category;

        // Clean differentiating words, auto-posted tags, and dates
        let cleanName = rawSource.replace(/\(auto-posted\)/gi, '')
                                 .replace(/auto-posted/gi, '')
                                 .replace(/interest payment for/gi, '')
                                 .replace(/principal repayment for/gi, '')
                                 .replace(/interest payment/gi, '')
                                 .replace(/principal repayment/gi, '')
                                 .replace(/interest portion for/gi, '')
                                 .replace(/principal portion for/gi, '')
                                 .replace(/interest portion/gi, '')
                                 .replace(/principal portion/gi, '')
                                 .replace(/interest for/gi, '')
                                 .replace(/principal for/gi, '')
                                 .replace(/repayment for/gi, '')
                                 .replace(/payment for/gi, '')
                                 .replace(/interest/gi, '')
                                 .replace(/principal/gi, '')
                                 .replace(/repayment/gi, '')
                                 .replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi, '')
                                 .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/gi, '')
                                 .replace(/\b20\d{2}\b/g, '')
                                 .replace(/[-–—/\\:,#]/g, ' ')
                                 .replace(/\s+/g, ' ')
                                 .trim();

        // If description didn't contain the specific loan name, try category
        if ((!cleanName || cleanName.toLowerCase() === 'loan' || cleanName.toLowerCase() === 'emi' || cleanName.toLowerCase() === 'for') && category) {
          cleanName = category.replace(/interest payment for/gi, '')
                              .replace(/principal repayment for/gi, '')
                              .replace(/interest payment/gi, '')
                              .replace(/principal repayment/gi, '')
                              .replace(/interest/gi, '')
                              .replace(/principal/gi, '')
                              .replace(/repayment/gi, '')
                              .replace(/[-–—/\\:,#]/g, ' ')
                              .replace(/\s+/g, ' ')
                              .trim();
        }

        cleanName = cleanName.replace(/^[-:\s]+|[-:\s]+$/g, '');

        if (!cleanName || cleanName.toLowerCase() === 'loan' || cleanName.toLowerCase() === 'emi' || cleanName.toLowerCase() === 'for') {
          breakdownCategory = 'Loan EMI';
        } else {
          cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
          if (!cleanName.toLowerCase().endsWith('emi')) {
            breakdownCategory = cleanName + ' EMI';
          } else {
            breakdownCategory = cleanName;
          }
        }
      }

      breakdown[breakdownCategory] = (breakdown[breakdownCategory] || 0) + amount;
    });

    // Round all values
    Object.keys(breakdown).forEach(function (key) {
      breakdown[key] = Math.round(breakdown[key] * 100) / 100;
    });

    return breakdown;
  } catch (e) {
    Logger.log('Error in getCategoryBreakdown: ' + e.message);
    return {};
  }
}



// ========================================================================
//  TRANSACTION CRUD
// ========================================================================

/**
 * Adds a new transaction (Income, Expense, or Transfer).
 * Handles Credit Card / Loan inverted balance logic.
 * For transfers: supports both account-to-account and external transfers.
 * 
 * @param {Object} transactionData - Transaction details.
 * @param {string} transactionData.accountId - Source account ID.
 * @param {string} transactionData.date - Transaction date string.
 * @param {string} transactionData.type - 'Income', 'Expense', or 'Transfer'.
 * @param {string} transactionData.category - Category name.
 * @param {number} transactionData.amount - Transaction amount.
 * @param {string} [transactionData.description] - Optional description.
 * @param {string} [transactionData.toAccountId] - Destination account ID (for transfers).
 * @param {string} [transactionData.toExternal] - External recipient (for transfers).
 * @param {string} [transactionData.transferType] - 'account' or 'external'.
 * @param {string} [transactionData.tags] - Comma separated tags.
 * @param {Array}  [transactionData.splits] - Array of {category, amount, description, tags} for Split Transactions.
 * @returns {Object} Result with success flag, transactionId, newBalance, and message.
 */
function addTransaction(transactionData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);

    if (!txSheet || !accSheet) {
      return { success: false, message: 'Required sheets not found. Please run Setup All Sheets first.' };
    }

    const amount = safeToNumber(transactionData.amount);
    if (amount <= 0) {
      return { success: false, message: 'Amount must be greater than zero.' };
    }

    const type = safeToString(transactionData.type);
    // Duplicate submission protection using clientToken
    const clientToken = transactionData.clientToken;
    const scriptProps = PropertiesService.getScriptProperties();
    if (clientToken) {
      const existing = scriptProps.getProperty(clientToken);
      if (existing && existing !== 'in-progress') {
        // Token already processed, return previous success response
        return { success: true, message: 'Duplicate submission ignored', transactionId: existing };
      } else if (!existing) {
        // Mark token as in-progress (temporary placeholder)
        scriptProps.setProperty(clientToken, 'in-progress');
      }
    }
    const accountId = safeToString(transactionData.accountId);
    const txDate = createDateOnlyForSheet(transactionData.date);
    const category = safeToString(transactionData.category);
    const description = safeToString(transactionData.description || '');
    const attachmentUrl = safeToString(transactionData.attachmentUrl || '');
    const tags = safeToString(transactionData.tags || '');
    const linkedInvestmentId = safeToString(transactionData.linkedInvestmentId || '');

    // Get account data
    const accData = accSheet.getRange(2, 1, Math.max(accSheet.getLastRow() - 1, 1), 10).getValues();
    const accIndex = _findRowIndex(accData, accountId, 0);
    if (accIndex === -1) {
      return { success: false, message: 'Account not found: ' + accountId };
    }

    const accountType = safeToString(accData[accIndex][2]);
    let currentBalance = safeToNumber(accData[accIndex][4]);

    if (type === 'Transfer') {
      const transferType = safeToString(transactionData.transferType || 'external');

      if (transferType === 'account') {
        // Account-to-account transfer: create 2 entries
        const toAccountId = safeToString(transactionData.toAccountId);
        const toAccIndex = _findRowIndex(accData, toAccountId, 0);
        if (toAccIndex === -1) {
          return { success: false, message: 'Destination account not found: ' + toAccountId };
        }

        const baseId = getNextSequentialId('TRF');
        const outId = baseId + '_OUT';
        const inId = baseId + '_IN';

        // Debit source account
        const toAccountType = safeToString(accData[toAccIndex][2]);
        let toCurrentBalance = safeToNumber(accData[toAccIndex][4]);

        // Source account: debit
        const sourceNewBalance = _calculateNewBalance(currentBalance, amount, 'Expense', accountType);
        // Destination account: credit
        const destNewBalance = _calculateNewBalance(toCurrentBalance, amount, 'Income', toAccountType);

        // Write both transaction rows
        txSheet.appendRow([
          outId, accountId, txDate, 'Transfer', category, amount,
          description || 'Transfer to ' + safeToString(accData[toAccIndex][1]),
          sourceNewBalance, toAccountId, '', 'account', attachmentUrl, Session.getActiveUser().getEmail(), '', tags,
          '', '', '', 0, 0, linkedInvestmentId
        ]);
        txSheet.appendRow([
          inId, toAccountId, txDate, 'Transfer', category, amount,
          description || 'Transfer from ' + safeToString(accData[accIndex][1]),
          destNewBalance, accountId, '', 'account', attachmentUrl, Session.getActiveUser().getEmail(), '', tags,
          '', '', '', 0, 0, linkedInvestmentId
        ]);

        // Update both account balances
        accSheet.getRange(accIndex + 2, 5).setValue(sourceNewBalance);
        accSheet.getRange(toAccIndex + 2, 5).setValue(destNewBalance);

        if (linkedInvestmentId) {
          const invAmount = type === 'Income' ? -amount : amount;
          _updateInvestmentAmount(linkedInvestmentId, invAmount);
        }
        invalidateAllCaches();
        if (clientToken) scriptProps.setProperty(clientToken, baseId);
        return {
          success: true,
          transactionId: baseId,
          newBalance: sourceNewBalance,
          message: 'Transfer of ₹' + amount.toLocaleString() + ' completed successfully.'
        };

      } else {
        // External transfer: single entry, debit source
        const txId = getNextSequentialId('TRF');
        const toExternal = safeToString(transactionData.toExternal || '');
        const newBalance = _calculateNewBalance(currentBalance, amount, 'Expense', accountType);

        txSheet.appendRow([
          txId, accountId, txDate, 'Transfer', category, amount,
          description || 'External transfer',
          newBalance, '', toExternal, 'external', attachmentUrl, Session.getActiveUser().getEmail(), '', tags,
          '', '', '', 0, 0, linkedInvestmentId
        ]);

        accSheet.getRange(accIndex + 2, 5).setValue(newBalance);

        if (linkedInvestmentId) {
          const invAmount = type === 'Income' ? -amount : amount;
          _updateInvestmentAmount(linkedInvestmentId, invAmount);
        }
        invalidateAllCaches();
        if (clientToken) scriptProps.setProperty(clientToken, txId);
        return {
          success: true,
          transactionId: txId,
          newBalance: newBalance,
          message: 'External transfer of ₹' + amount.toLocaleString() + ' recorded.'
        };
      }

    } else {
      // Income or Expense (Check for Splits)
      if (transactionData.splits && transactionData.splits.length > 0) {
        const parentId = getNextSequentialId('SPLIT');
        let currentIterBalance = currentBalance;
        transactionData.splits.forEach((split) => {
          const childId = getNextSequentialId(type === 'Income' ? 'INC' : 'EXP');
          currentIterBalance = _calculateNewBalance(currentIterBalance, split.amount, type, accountType);
          txSheet.appendRow([
            childId, accountId, txDate, type, split.category || category, split.amount,
            split.description || description, currentIterBalance, '', '', '', attachmentUrl, Session.getActiveUser().getEmail(), parentId, split.tags || tags,
            split.subCategory || '', transactionData.vendor || '', transactionData.paymentMethod || '', safeToNumber(split.gst || 0), safeToNumber(split.tax || 0), linkedInvestmentId
          ]);
        });
        accSheet.getRange(accIndex + 2, 5).setValue(currentIterBalance);
        if (linkedInvestmentId) {
          const invAmount = type === 'Income' ? -amount : amount;
          _updateInvestmentAmount(linkedInvestmentId, invAmount);
        }
        invalidateAllCaches();
        // Store token with parent transaction ID for split transaction
        if (clientToken) scriptProps.setProperty(clientToken, parentId);
        return {
          success: true,
          transactionId: parentId,
          newBalance: currentIterBalance,
          message: type + ' (Split) of ₹' + amount.toLocaleString() + ' recorded successfully.'
        };
      } else {
        const prefix = type === 'Income' ? 'INC' : 'EXP';
        const txId = getNextSequentialId(prefix);
        const newBalance = _calculateNewBalance(currentBalance, amount, type, accountType);

        txSheet.appendRow([
          txId, accountId, txDate, type, category, amount,
          description, newBalance, '', '', '', attachmentUrl, Session.getActiveUser().getEmail(), '', tags,
          transactionData.subCategory || '', transactionData.vendor || '', transactionData.paymentMethod || '',
          safeToNumber(transactionData.gst || 0), safeToNumber(transactionData.tax || 0), linkedInvestmentId
        ]);

        accSheet.getRange(accIndex + 2, 5).setValue(newBalance);

        if (linkedInvestmentId) {
          const invAmount = type === 'Income' ? -amount : amount;
          _updateInvestmentAmount(linkedInvestmentId, invAmount);
        }
        invalidateAllCaches();
        if (clientToken) scriptProps.setProperty(clientToken, txId);
        return {
          success: true,
          transactionId: txId,
          newBalance: newBalance,
          message: type + ' of ₹' + amount.toLocaleString() + ' recorded successfully.'
        };
      }
    }


  } catch (e) {
    Logger.log('Error in addTransaction: ' + e.message);
    return { success: false, message: 'Error adding transaction: ' + e.message };
  }
}

/**
 * Calculates new balance based on transaction type and account type.
 * Credit Card: Expense increases balance, Income decreases balance.
 * Loan: Expense (EMI) decreases balance.
 * Normal: Income adds, Expense subtracts.
 * @private
 */
function _calculateNewBalance(currentBalance, amount, type, accountType) {
  if (accountType === 'Credit Card') {
    // Credit Card: Expense increases outstanding, Income (payment) decreases
    if (type === 'Expense') {
      return currentBalance + amount;
    } else if (type === 'Income') {
      return currentBalance - amount;
    }
  } else if (accountType === 'Loan') {
    // Loan: Expense (EMI payment) decreases remaining balance
    if (type === 'Expense') {
      return currentBalance - amount;
    } else if (type === 'Income') {
      return currentBalance + amount;
    }
  }

  // Normal accounts
  if (type === 'Income') {
    return currentBalance + amount;
  } else if (type === 'Expense') {
    return currentBalance - amount;
  }

  return currentBalance;
}

/**
 * Edits an existing transaction. Reverses old balance impact and applies new.
 * @param {string} transactionId - The ID of the transaction to edit.
 * @param {Object} updatedData - New transaction data fields.
 * @returns {Object} Result with success flag and message.
 */
function editTransaction(transactionId, updatedData) {
  try {
    if (transactionId.endsWith('_OUT') || transactionId.endsWith('_IN') || (updatedData.type === 'Transfer' && updatedData.transferType === 'account')) {
      return { success: false, message: 'Account-to-account transfers cannot be edited directly to maintain balance integrity. Please delete and recreate the transfer.' };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);

    if (!txSheet || !accSheet || txSheet.getLastRow() < 2) {
      return { success: false, message: 'Transaction sheet not found or empty.' };
    }

    const txData = txSheet.getRange(2, 1, Math.max(txSheet.getLastRow() - 1, 1), 21).getValues();
    const txIndex = _findRowIndex(txData, transactionId, 0);
    if (txIndex === -1) {
      return { success: false, message: 'Transaction not found: ' + transactionId };
    }

    const oldRow = txData[txIndex];
    const oldAccountId = safeToString(oldRow[1]);
    const oldType = safeToString(oldRow[3]);
    const oldAmount = safeToNumber(oldRow[5]);

    // Get account data
    const accData = accSheet.getRange(2, 1, Math.max(accSheet.getLastRow() - 1, 1), 10).getValues();
    const oldAccIndex = _findRowIndex(accData, oldAccountId, 0);
    if (oldAccIndex === -1) {
      return { success: false, message: 'Original account not found.' };
    }

    const oldAccountType = safeToString(accData[oldAccIndex][2]);
    let currentBalance = safeToNumber(accData[oldAccIndex][4]);

    // Reverse old transaction's impact
    currentBalance = _reverseBalanceImpact(currentBalance, oldAmount, oldType, oldAccountType);
    
    const oldLinkedInvestmentId = safeToString(oldRow[20] || '');
    if (oldLinkedInvestmentId) {
      const reverseInvAmount = oldType === 'Income' ? oldAmount : -oldAmount;
      _updateInvestmentAmount(oldLinkedInvestmentId, reverseInvAmount);
    }

    // Apply new transaction impact
    const newType = safeToString(updatedData.type || oldType);
    const newAmount = safeToNumber(updatedData.amount || oldAmount);
    const newAccountId = safeToString(updatedData.accountId || oldAccountId);
    const newCategory = safeToString(updatedData.category || oldRow[4]);
    const updatedDescription = safeToString(updatedData.description !== undefined ? updatedData.description : oldRow[6]);
    const updatedAttachmentUrl = safeToString(updatedData.attachmentUrl !== undefined ? updatedData.attachmentUrl : oldRow[11]);
    const updatedTags = safeToString(updatedData.tags !== undefined ? updatedData.tags : oldRow[14]);
    const newLinkedInvestmentId = safeToString(updatedData.linkedInvestmentId !== undefined ? updatedData.linkedInvestmentId : oldLinkedInvestmentId);
    const newDate = updatedData.date ? createDateOnlyForSheet(updatedData.date) : oldRow[2];

    let newBalance;
    if (newAccountId === oldAccountId) {
      // Same account — apply new impact to reversed balance
      newBalance = _calculateNewBalance(currentBalance, newAmount, newType, oldAccountType);
      accSheet.getRange(oldAccIndex + 2, 5).setValue(newBalance);
    } else {
      // Different account — update old account with reversed balance
      accSheet.getRange(oldAccIndex + 2, 5).setValue(currentBalance);

      // Update new account
      const newAccIndex = _findRowIndex(accData, newAccountId, 0);
      if (newAccIndex === -1) {
        return { success: false, message: 'New account not found: ' + newAccountId };
      }
      const newAccountType = safeToString(accData[newAccIndex][2]);
      let newAccBalance = safeToNumber(accData[newAccIndex][4]);
      newBalance = _calculateNewBalance(newAccBalance, newAmount, newType, newAccountType);
      accSheet.getRange(newAccIndex + 2, 5).setValue(newBalance);
    }

    // Update the transaction row
    const rowNum = txIndex + 2;
    txSheet.getRange(rowNum, 2).setValue(newAccountId);
    txSheet.getRange(rowNum, 3).setValue(newDate);
    txSheet.getRange(rowNum, 4).setValue(newType);
    txSheet.getRange(rowNum, 5).setValue(newCategory);
    txSheet.getRange(rowNum, 6).setValue(newAmount);
    txSheet.getRange(rowNum, 7).setValue(updatedDescription);
    txSheet.getRange(rowNum, 8).setValue(newBalance);
    if (txSheet.getMaxColumns() < 15) txSheet.insertColumnAfter(txSheet.getMaxColumns());
    txSheet.getRange(rowNum, 12).setValue(updatedAttachmentUrl);
    txSheet.getRange(rowNum, 15).setValue(updatedTags);
    txSheet.getRange(rowNum, 16).setValue(updatedData.subCategory !== undefined ? updatedData.subCategory : (oldRow[15] || ''));
    txSheet.getRange(rowNum, 17).setValue(updatedData.vendor !== undefined ? updatedData.vendor : (oldRow[16] || ''));
    txSheet.getRange(rowNum, 18).setValue(updatedData.paymentMethod !== undefined ? updatedData.paymentMethod : (oldRow[17] || ''));
    txSheet.getRange(rowNum, 19).setValue(updatedData.gst !== undefined ? safeToNumber(updatedData.gst) : safeToNumber(oldRow[18] || 0));
    txSheet.getRange(rowNum, 20).setValue(updatedData.tax !== undefined ? safeToNumber(updatedData.tax) : safeToNumber(oldRow[19] || 0));
    txSheet.getRange(rowNum, 21).setValue(newLinkedInvestmentId);

    if (newLinkedInvestmentId) {
      const applyInvAmount = newType === 'Income' ? -newAmount : newAmount;
      _updateInvestmentAmount(newLinkedInvestmentId, applyInvAmount);
    }

    invalidateAllCaches();
    return { success: true, message: 'Transaction updated successfully.' };
  } catch (e) {
    Logger.log('Error in editTransaction: ' + e.message);
    return { success: false, message: 'Error editing transaction: ' + e.message };
  }
}

/**
 * Reverses a transaction's balance impact.
 * @private
 */
function _reverseBalanceImpact(currentBalance, amount, type, accountType) {
  if (accountType === 'Credit Card') {
    if (type === 'Expense') return currentBalance - amount;
    if (type === 'Income') return currentBalance + amount;
  } else if (accountType === 'Loan') {
    if (type === 'Expense') return currentBalance + amount;
    if (type === 'Income') return currentBalance - amount;
  }

  if (type === 'Income') return currentBalance - amount;
  if (type === 'Expense') return currentBalance + amount;

  return currentBalance;
}

/**
 * Deletes a transaction and reverses its balance impact.
 * For transfer pairs (IDs ending in _OUT/_IN), deletes both entries.
 * @param {string} transactionId - The ID of the transaction to delete.
 * @returns {Object} Result with success flag and message.
 */
function deleteTransaction(transactionId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);

    if (!txSheet || !accSheet || txSheet.getLastRow() < 2) {
      return { success: false, message: 'Transaction sheet not found or empty.' };
    }

    const txData = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 21).getValues();
    const accData = accSheet.getRange(2, 1, Math.max(accSheet.getLastRow() - 1, 1), 7).getValues();

    // Check if this is a transfer pair
    const baseId = transactionId.replace(/_OUT$|_IN$/, '');
    const outId = baseId + '_OUT';
    const inId = baseId + '_IN';

    // Collect rows to delete (in reverse order to avoid index shifting)
    const rowsToDelete = [];

    // Check for transfer pair
    const outIndex = _findRowIndex(txData, outId, 0);
    const inIndex = _findRowIndex(txData, inId, 0);

    if (outIndex !== -1 && inIndex !== -1) {
      // Transfer pair — reverse both balances
      _reverseAndUpdateAccountBalance(txData[outIndex], accData, accSheet);
      _reverseAndUpdateAccountBalance(txData[inIndex], accData, accSheet);
      _reverseAndUpdateInvestmentAmount(txData[outIndex]); // only process once for pairs

      // Collect rows (add 2 for header offset)
      rowsToDelete.push(outIndex + 2);
      rowsToDelete.push(inIndex + 2);
    } else {
      // Single transaction
      const txIndex = _findRowIndex(txData, transactionId, 0);
      if (txIndex === -1) {
        return { success: false, message: 'Transaction not found: ' + transactionId };
      }

      _reverseAndUpdateAccountBalance(txData[txIndex], accData, accSheet);
      _reverseAndUpdateInvestmentAmount(txData[txIndex]);
      rowsToDelete.push(txIndex + 2);
    }

    // Sort rows in descending order to delete from bottom up
    rowsToDelete.sort(function (a, b) { return b - a; });
    rowsToDelete.forEach(function (rowNum) {
      txSheet.deleteRow(rowNum);
    });

    invalidateAllCaches();
    return { success: true, message: 'Transaction deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteTransaction: ' + e.message);
    return { success: false, message: 'Error deleting transaction: ' + e.message };
  }
}

/**
 * Reverses a transaction's investment impact.
 * @private
 */
function _reverseAndUpdateInvestmentAmount(txRow) {
  const type = safeToString(txRow[3]);
  const amount = safeToNumber(txRow[5]);
  const linkedInvestmentId = safeToString(txRow[20] || '');
  if (linkedInvestmentId) {
    const invAmount = type === 'Income' ? amount : -amount;
    _updateInvestmentAmount(linkedInvestmentId, invAmount);
  }
}

/**
 * Reverses a transaction's balance impact and updates the account sheet.
 * @private
 */
function _reverseAndUpdateAccountBalance(txRow, accData, accSheet) {
  const accountId = safeToString(txRow[1]);
  const type = safeToString(txRow[3]);
  const amount = safeToNumber(txRow[5]);

  const accIndex = _findRowIndex(accData, accountId, 0);
  if (accIndex === -1) return;

  const accountType = safeToString(accData[accIndex][2]);
  let currentBalance = safeToNumber(accData[accIndex][4]);
  const newBalance = _reverseBalanceImpact(currentBalance, amount, type, accountType);

  accSheet.getRange(accIndex + 2, 5).setValue(newBalance);
  // Update in-memory data too for subsequent operations in same call
  accData[accIndex][4] = newBalance;
}

/**
 * Returns paginated and filtered transactions.
 * @param {number} [page=1] - Page number (1-indexed).
 * @param {number} [pageSize=20] - Number of transactions per page.
 * @param {Object} [filters={}] - Filter criteria.
 * @returns {Object} Paginated result with transactions array, total, page, pageSize, totalPages.
 */
function getTransactionsPaginated(page, pageSize, filters) {
  try {
    page = page || 1;
    pageSize = pageSize || 20;
    filters = filters || {};

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { transactions: [], total: 0, page: page, pageSize: pageSize, totalPages: 0 };
    }

    // Build Account ID -> { name, type } map for fast searching across account names
    const accountMap = {};
    try {
      const accSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ACCOUNTS);
      if (accSheet && accSheet.getLastRow() >= 2) {
        const accData = accSheet.getRange(2, 1, accSheet.getLastRow() - 1, 3).getValues();
        accData.forEach(function (r) {
          const accId = safeToString(r[0]);
          if (accId) {
            accountMap[accId] = {
              name: safeToString(r[1]),
              type: safeToString(r[2])
            };
          }
        });
      }
    } catch (errAcc) {
      Logger.log('Warning in getTransactionsPaginated reading accounts: ' + errAcc.message);
    }

    const numCols = Math.min(21, sheet.getLastColumn());
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getValues();

    // Map all transactions
    let transactions = data
      .filter(function (row) { return row[0] !== '' && row[0] !== null; })
      .map(function (row, idx) {
        return {
          _index: idx,
          id: safeToString(row[0]),
          accountId: safeToString(row[1]),
          date: parseAndSerializeDateOnly(row[2]),
          type: safeToString(row[3]),
          category: safeToString(row[4]),
          amount: safeToNumber(row[5]),
          description: safeToString(row[6]),
          balance: safeToNumber(row[7]),
          toAccountId: safeToString(row[8]),
          toExternal: safeToString(row[9]),
          transferType: safeToString(row[10]),
          attachmentUrl: safeToString(row[11]),
          parentTransactionId: safeToString(row[13]),
          tags: safeToString(row[14]),
          subCategory: safeToString(row[15] || ''),
          vendor: safeToString(row[16] || ''),
          paymentMethod: safeToString(row[17] || ''),
          gst: safeToNumber(row[18] || 0),
          tax: safeToNumber(row[19] || 0),
          linkedInvestmentId: safeToString(row[20] || '')
        };
      });

    // Apply search text filter across Description, Category, SubCategory, Account Name, Account ID, Type, Amount, Vendor, PaymentMethod, Tags, ID, Notes/External
    if (filters.searchText && typeof filters.searchText === 'string') {
      const rawSearch = filters.searchText.trim().toLowerCase();
      if (rawSearch) {
        const terms = rawSearch.split(/\s+/).filter(Boolean);
        transactions = transactions.filter(function (tx) {
          const accObj = accountMap[tx.accountId] || {};
          const toAccObj = accountMap[tx.toAccountId] || {};

          const accName = (accObj.name || '').toLowerCase();
          const accType = (accObj.type || '').toLowerCase();
          const toAccName = (toAccObj.name || '').toLowerCase();
          const toAccType = (toAccObj.type || '').toLowerCase();

          const desc = (tx.description || '').toLowerCase();
          const cat = (tx.category || '').toLowerCase();
          const subCat = (tx.subCategory || '').toLowerCase();
          const accId = (tx.accountId || '').toLowerCase();
          const toAccId = (tx.toAccountId || '').toLowerCase();
          const txType = (tx.type || '').toLowerCase();
          const vendor = (tx.vendor || '').toLowerCase();
          const payMethod = (tx.paymentMethod || '').toLowerCase();
          const tags = (tx.tags || '').toLowerCase();
          const id = (tx.id || '').toLowerCase();
          const ext = (tx.toExternal || '').toLowerCase();
          const dateStr = (tx.date || '').toLowerCase();
          const amtStr = String(tx.amount || '');
          const absAmtStr = String(Math.abs(tx.amount || 0));

          // Combine searchable text
          const haystack = [
            desc, cat, subCat,
            accName, accType, accId,
            toAccName, toAccType, toAccId,
            txType, vendor, payMethod,
            tags, id, ext, dateStr,
            amtStr, absAmtStr
          ].join(' ');

          return terms.every(function (term) {
            return haystack.indexOf(term) >= 0;
          });
        });
      }
    }

    if (filters.type) {
      transactions = transactions.filter(function (tx) {
        return tx.type === filters.type;
      });
    }

    if (filters.accountId) {
      transactions = transactions.filter(function (tx) {
        return tx.accountId === filters.accountId;
      });
    }

    if (filters.category) {
      transactions = transactions.filter(function (tx) {
        return tx.category === filters.category;
      });
    }
    
    if (filters.linkedInvestmentId) {
      transactions = transactions.filter(function (tx) {
        return tx.linkedInvestmentId === filters.linkedInvestmentId;
      });
    }

    if (filters.dateFrom) {
      const dateFrom = parseDateOnly(filters.dateFrom);
      if (dateFrom) {
        transactions = transactions.filter(function (tx) {
          const txDate = parseDateOnly(tx.date);
          return txDate && txDate >= dateFrom;
        });
      }
    }

    if (filters.dateTo) {
      const dateTo = parseDateOnly(filters.dateTo);
      if (dateTo) {
        transactions = transactions.filter(function (tx) {
          const txDate = parseDateOnly(tx.date);
          return txDate && txDate <= dateTo;
        });
      }
    }

    // Sort by date descending (Newest to Oldest)
    transactions.sort(function (a, b) {
      const dateA = parseDateOnly(a.date) || new Date(0);
      const dateB = parseDateOnly(b.date) || new Date(0);
      const diff = dateB.getTime() - dateA.getTime();
      if (diff === 0) {
        return (b._index || 0) - (a._index || 0); // Newest first
      }
      return diff;
    });

    // Calculate Tax Summary and Totals for the full filtered dataset
    let income = 0;
    let deductions = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    let totalTransfers = 0;
    let totalInvestments = 0;
    let totalLiabilities = 0;

    transactions.forEach(function(tx) {
      const isLiability = isLiabilityCategory(tx.category, tx.description);
      const isInvestment = isInvestmentCategory(tx.category, tx.description);
      
      const isDeductible = (tx.tags && tx.tags.toLowerCase().indexOf('taxdeductible') !== -1) || isInvestment;

      if (isLiability) {
        totalLiabilities += tx.amount;
      }
      if (isInvestment) {
        totalInvestments += tx.amount;
      }
      
      if (tx.type === 'Income') {
        income += tx.amount;
        totalIncome += tx.amount;
      } else if (tx.type === 'Expense') {
        totalExpense += tx.amount;
        if (isDeductible) deductions += tx.amount;
      } else if (tx.type === 'Transfer') {
        totalTransfers += tx.amount;
      }
    });
    const taxable = Math.max(0, income - deductions);
    let taxLiability = 0;
    if (taxable > 500000) {
      taxLiability = (taxable - 500000) * 0.20; // 20% roughly over 5L
    }

    const total = transactions.length;
    let totalPages = Math.ceil(total / pageSize);
    if (totalPages === 0) totalPages = 1;
    
    if (page === 'last' || page === -1) {
      page = totalPages;
    } else if (page > totalPages) {
      page = totalPages;
    }
    if (page < 1) page = 1;

    const startIndex = (page - 1) * pageSize;
    const pagedTransactions = transactions.slice(startIndex, startIndex + pageSize);

    let periodOpeningBalance = 0;
    function isExcludedReportAccount(a) {
      if (!a) return false;
      const name = safeToString(a.name).toLowerCase().trim();
      const type = safeToString(a.type).toLowerCase().trim();
      const isIppb = name.indexOf('ippb') >= 0 || name.indexOf('india post') >= 0;
      const isFd = name.indexOf('fd') >= 0 || name.indexOf('fixed deposit') >= 0 || type.indexOf('fixed deposit') >= 0 || type.indexOf('fd') >= 0;
      if (isIppb && isFd) return true;
      if (name.indexOf('ippb fd') >= 0) return true;
      if (name.indexOf('sukanya') >= 0 || name.indexOf('ssy') >= 0) return true;
      return false;
    }

    if (filters.dateFrom && typeof getAccountSummaryData === 'function') {
      try {
        const accSum = getAccountSummaryData(filters.dateFrom, filters.dateTo);
        if (accSum && accSum.length) {
          const eligible = accSum.filter(function (a) { return !isExcludedReportAccount(a); });
          periodOpeningBalance = eligible.reduce(function (s, a) { return s + (safeToNumber(a.opening) || 0); }, 0);
        }
      } catch (eAccSum) {
        Logger.log('Error calculating periodOpeningBalance: ' + eAccSum.message);
      }
    } else {
      try {
        const accs = getAccounts();
        if (accs && accs.length) {
          const eligible = accs.filter(function (a) { return !isExcludedReportAccount(a); });
          periodOpeningBalance = eligible.reduce(function (s, a) { return s + (safeToNumber(a.openingBalance) || 0); }, 0);
        }
      } catch (eAccs) {
        Logger.log('Error calculating fallback opening balance: ' + eAccs.message);
      }
    }

    return {
      transactions: pagedTransactions,
      periodOpeningBalance: Math.round(periodOpeningBalance * 100) / 100,
      taxSummary: {
        income: income,
        deductions: deductions,
        taxable: taxable,
        taxLiability: taxLiability
      },
      summary: {
        totalIncome: totalIncome,
        totalExpense: totalExpense,
        totalTransfers: totalTransfers,
        totalInvestments: totalInvestments,
        totalLiabilities: totalLiabilities,
        netCashFlow: totalIncome - totalExpense
      },
      total: total,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages
    };
  } catch (e) {
    Logger.log('Error in getTransactionsPaginated: ' + e.message);
    return { transactions: [], periodOpeningBalance: 0, total: 0, page: page || 1, pageSize: pageSize || 20, totalPages: 0 };
  }
}

// Export CSV helper respecting column order and optional ID inclusion
function generateCSV(sheetName, includeIds) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return '';
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return '';
  const headerMap = {
    Date: 0,
    Type: 1,
    Category: 2,
    Account: 3,
    Description: 4,
    Amount: 5,
    Status: 6,
    Notes: 7
  };
  const desiredOrder = ['Date','Type','Category','Account','Description','Amount','Status','Notes'];
  const headers = includeIds ? data[0] : data[0].filter((_, idx) => !['ID','InternalID'].includes(data[0][idx]));
  const rows = [];
  rows.push(desiredOrder.map(col => headers[headerMap[col]]).join(','));
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const ordered = desiredOrder.map(col => row[headerMap[col]]);
    rows.push(ordered.join(','));
  }
  return rows.join('\n');
}

// Export XLSX helper (basic implementation using SpreadsheetApp utilities)
function generateXLSX(sheetName, includeIds) {
  const csv = generateCSV(sheetName, includeIds);
  const blob = Utilities.newBlob(csv, 'text/csv', sheetName + '.csv');
  // Convert CSV to XLSX via Advanced Drive API is out of scope; returning CSV for now.
  return blob;
}


// ========================================================================
//  ACCOUNT CRUD
// ========================================================================

/**
 * Adds a new account.
 * @param {Object} accountData - {name, type, openingBalance}
 * @returns {Object} Result with success, accountId, and message.
 */
function addAccount(accountData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
    if (!sheet) {
      return { success: false, message: 'Accounts sheet not found. Please run Setup All Sheets.' };
    }

    const name = safeToString(accountData.name).trim();
    if (!name) {
      return { success: false, message: 'Account name is required.' };
    }

    const accountId = getNextSequentialId('ACC');
    const openingBalance = safeToNumber(accountData.openingBalance);
    const createdDate = createDateOnlyForSheet(new Date());
    const status = safeToString(accountData.status) || 'Active';

    sheet.appendRow([
      accountId,
      name,
      safeToString(accountData.type),
      openingBalance,
      openingBalance, // currentBalance starts at openingBalance
      'INR',
      createdDate,
      status
    ]);

    invalidateAllCaches();
    return {
      success: true,
      accountId: accountId,
      message: 'Account "' + name + '" created successfully.'
    };
  } catch (e) {
    Logger.log('Error in addAccount: ' + e.message);
    return { success: false, message: 'Error creating account: ' + e.message };
  }
}

/**
 * Edits an existing account's name and type.
 * @param {string} accountId - The account ID to edit.
 * @param {Object} updatedData - {name, type}
 * @returns {Object} Result with success flag and message.
 */
function editAccount(accountId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Accounts sheet not found or empty.' };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const rowIndex = _findRowIndex(data, accountId, 0);
    if (rowIndex === -1) {
      return { success: false, message: 'Account not found: ' + accountId };
    }

    const rowNum = rowIndex + 2;
    if (updatedData.name) {
      sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.name).trim());
    }
    if (updatedData.type) {
      sheet.getRange(rowNum, 3).setValue(safeToString(updatedData.type));
    }
    if (updatedData.openingBalance !== undefined) {
      sheet.getRange(rowNum, 4).setValue(safeToNumber(updatedData.openingBalance));
    }
    if (updatedData.status) {
      sheet.getRange(rowNum, 8).setValue(safeToString(updatedData.status));
    }

    invalidateAllCaches();
    return { success: true, message: 'Account updated successfully.' };
  } catch (e) {
    Logger.log('Error in editAccount: ' + e.message);
    return { success: false, message: 'Error editing account: ' + e.message };
  }
}

/**
 * Deletes an account after checking for existing transactions.
 * @param {string} accountId - The account ID to delete.
 * @returns {Object} Result with success flag and message.
 */
function deleteAccount(accountId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);

    if (!accSheet || accSheet.getLastRow() < 2) {
      return { success: false, message: 'Accounts sheet not found or empty.' };
    }

    // Check for existing transactions
    if (txSheet && txSheet.getLastRow() >= 2) {
      const txData = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 2).getValues();
      const hasTransactions = txData.some(function (row) {
        return safeToString(row[1]) === accountId;
      });
      if (hasTransactions) {
        return { success: false, message: 'Cannot delete account with existing transactions. Delete all transactions first.' };
      }
    }

    const accData = accSheet.getRange(2, 1, accSheet.getLastRow() - 1, 7).getValues();
    const rowIndex = _findRowIndex(accData, accountId, 0);
    if (rowIndex === -1) {
      return { success: false, message: 'Account not found: ' + accountId };
    }

    accSheet.deleteRow(rowIndex + 2);
    invalidateAllCaches();
    return { success: true, message: 'Account deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteAccount: ' + e.message);
    return { success: false, message: 'Error deleting account: ' + e.message };
  }
}


// ========================================================================
//  BUDGET CRUD
// ========================================================================

/**
 * Retrieves all budgets for a given month, calculating 'spent' dynamically
 * from the Transactions sheet.
 * @param {string} [month] - YYYY-MM format string. Defaults to current month.
 * @returns {Object[]} Array of budget objects.
 */
function getBudgets(month) {
  try {
    if (!month) {
      const now = new Date();
      month = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM');
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const budgetSheet = ss.getSheetByName(SHEET_NAMES.BUDGETS);
    if (!budgetSheet || budgetSheet.getLastRow() < 2) return [];

    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const txMaxCols = Math.max(1, txSheet ? txSheet.getLastColumn() : 1);
    const txData = (txSheet && txSheet.getLastRow() >= 2) ? txSheet.getRange(2, 1, txSheet.getLastRow() - 1, txMaxCols).getValues() : [];

    const budgetMaxCols = Math.max(1, budgetSheet.getLastColumn());
    const budgetData = budgetSheet.getRange(2, 1, budgetSheet.getLastRow() - 1, budgetMaxCols).getValues();

    // Build category spending map for the month from Transactions
    const categorySpending = _getCategorySpendingForMonth(month);

    const monthParts = month.split('-');
    const targetYear = parseInt(monthParts[0], 10);
    const targetMonth = parseInt(monthParts[1], 10) - 1; // 0-indexed
    const targetMonthStart = new Date(targetYear, targetMonth, 1);

    // Group and find the most recent budget per category
    const categoryBudgets = {};
    budgetData.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const category = safeToString(row[1]);
      let rowMonth = row[3];
      if (Object.prototype.toString.call(rowMonth) === '[object Date]') {
        rowMonth = rowMonth.getFullYear() + '-' + ('0' + (rowMonth.getMonth() + 1)).slice(-2);
      } else {
        rowMonth = safeToString(rowMonth).trim();
      }

      if (rowMonth <= month.trim()) {
        if (!categoryBudgets[category] || rowMonth > categoryBudgets[category].rowMonth) {
          categoryBudgets[category] = {
            row: row,
            rowMonth: rowMonth
          };
        }
      }
    });

    const finalBudgets = [];
    for (const category in categoryBudgets) {
      const entry = categoryBudgets[category];
      const row = entry.row;
      const baseLimit = safeToNumber(row[2]);
      const rolloverEnabled = safeToString(row[7]).toLowerCase() === 'true';
      const monthlyLimit = baseLimit;
      let rolloverAmount = 0;

      if (rolloverEnabled && row[8]) {
        const createdDate = parseDateOnly(row[8]);
        if (createdDate && createdDate < targetMonthStart) {
           const createdStart = new Date(createdDate.getFullYear(), createdDate.getMonth(), 1);
           let monthsPassed = (targetYear - createdStart.getFullYear()) * 12 + (targetMonth - createdStart.getMonth());
           if (monthsPassed > 0) {
             let pastSpent = 0;
             txData.forEach(function (tx) {
               if (safeToString(tx[3]) !== 'Expense' || safeToString(tx[4]) !== category) return;
               const txDate = parseDateOnly(tx[2]);
               if (!txDate) return;
               if (txDate.getTime() >= createdStart.getTime() && txDate.getTime() < targetMonthStart.getTime()) {
                 pastSpent += safeToNumber(tx[5]);
               }
             });
             const expectedAllowance = baseLimit * monthsPassed;
             rolloverAmount = expectedAllowance - pastSpent;
           }
        }
      }

      const spent = categorySpending[category] || 0;
      const remaining = monthlyLimit - spent;
      const percentage = monthlyLimit > 0 ? (spent / monthlyLimit) * 100 : 0;

      let status = 'under';
      if (percentage >= 100) {
        status = 'over';
      } else if (percentage >= 80) {
        status = 'warning';
      }

      finalBudgets.push({
        id: safeToString(row[0]),
        category: category,
        monthlyLimit: monthlyLimit,
        baseLimit: baseLimit,
        rolloverAmount: rolloverAmount,
        month: month.trim(),
        spent: Math.round(spent * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        status: status,
        rolloverEnabled: rolloverEnabled
      });
    }

    return finalBudgets;
  } catch (e) {
    Logger.log('Error in getBudgets: ' + e.message);
    return [];
  }
}
/**
 * Calculates the monthly average spending per category based on the last 3 months (90 days).
 * @returns {Object} A map of category names to their monthly average spending.
 */
function getCategoryAverages() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return {};
    
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - (90 * 24 * 60 * 60 * 1000));
    
    const categoryTotals = {};
    
    data.forEach(function(row) {
      if (!row[0]) return;
      const type = safeToString(row[3]);
      if (type !== 'Expense') return;
      
      const txDate = parseDateOnly(row[2]);
      if (!txDate || txDate < ninetyDaysAgo || txDate > now) return;
      
      const category = safeToString(row[4]);
      const amount = safeToNumber(row[5]);
      
      if (categoryTotals[category] === undefined) categoryTotals[category] = 0;
      categoryTotals[category] += amount;
    });
    
    const categoryAverages = {};
    for (let cat in categoryTotals) {
      categoryAverages[cat] = Math.round(categoryTotals[cat] / 3);
    }
    
    return categoryAverages;
  } catch(e) {
    Logger.log('Error in getCategoryAverages: ' + e.message);
    return {};
  }
}

/**
 * Returns the smart budget data (active month spending vs. last 3 completed months average)
 * for all categories of type 'Expense'.
 * @param {string} [activeMonthStr] - Active month in 'YYYY-MM' format.
 * @returns {Object} Smart budget data.
 */
function getSmartBudgetData(activeMonthStr) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();

    if (!activeMonthStr) {
      const now = new Date();
      activeMonthStr = Utilities.formatDate(now, tz, 'yyyy-MM');
    }
    
    const parts = activeMonthStr.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // 0-indexed month
    
    // 1. Get active month spend (only expenses)
    const activeStart = Utilities.formatDate(new Date(year, month, 1), tz, 'yyyy-MM-dd');
    const activeEnd = Utilities.formatDate(new Date(year, month + 1, 0), tz, 'yyyy-MM-dd');
    const activeMonthSpend = getCategoryBreakdown(activeStart, activeEnd);
    
    // 2. Get past 3 completed months spends (only expenses)
    const pastSpends = [];
    for (let i = 1; i <= 3; i++) {
      const dStart = new Date(year, month - i, 1);
      const dEnd = new Date(year, month - i + 1, 0);
      const startStr = Utilities.formatDate(dStart, tz, 'yyyy-MM-dd');
      const endStr = Utilities.formatDate(dEnd, tz, 'yyyy-MM-dd');
      pastSpends.push(getCategoryBreakdown(startStr, endStr));
    }

    // Load active Loans and Recurring Commitments as fixed baseline reference
    const loanCommitments = {};
    const loansSheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (loansSheet && loansSheet.getLastRow() >= 2) {
      const loanRows = loansSheet.getRange(2, 1, loansSheet.getLastRow() - 1, 12).getValues();
      loanRows.forEach(function(lRow) {
        const loanName = safeToString(lRow[1]).trim();
        let emi = safeToNumber(lRow[6]);
        const status = safeToString(lRow[11]).trim();
        if ((!status || status.toLowerCase() === 'active') && emi > 0 && loanName) {
          loanCommitments[loanName] = emi;
          loanCommitments[loanName + ' EMI'] = emi;
        }
      });
    }

    const recCommitments = {};
    const recSheet = ss.getSheetByName(SHEET_NAMES.RECURRING_TRANSACTIONS);
    if (recSheet && recSheet.getLastRow() >= 2) {
      const recRows = recSheet.getRange(2, 1, recSheet.getLastRow() - 1, 13).getValues();
      recRows.forEach(function(rRow) {
        const desc = safeToString(rRow[5]).trim();
        const rCat = safeToString(rRow[4]).trim();
        const rAmt = safeToNumber(rRow[2]);
        const status = safeToString(rRow[9]).trim();
        if ((!status || status.toLowerCase() === 'active') && rAmt > 0) {
          if (desc) {
            recCommitments[desc] = rAmt;
            recCommitments[desc + ' EMI'] = rAmt;
          }
          if (rCat) recCommitments[rCat] = rAmt;
        }
      });
    }
    
    // 3. Compile all unique categories
    const allCategories = new Set();
    Object.keys(activeMonthSpend).forEach(function(c) { allCategories.add(c); });
    pastSpends.forEach(function(spend) {
      Object.keys(spend).forEach(function(c) { allCategories.add(c); });
    });
    
    // 4. Calculate 3-month average for each category
    const threeMonthAverage = {};
    allCategories.forEach(function(cat) {
      // Evaluation A: Past 3 completed months
      let pastSum = 0;
      let pastCount = 0;
      for (let i = 0; i < 3; i++) {
        if (pastSpends[i][cat] > 0) {
          pastSum += pastSpends[i][cat];
          pastCount++;
        }
      }

      // Evaluation B: 3-month window ending in active month [activeMonth, month-1, month-2]
      let windowSum = (activeMonthSpend[cat] || 0);
      let windowCount = (activeMonthSpend[cat] > 0 ? 1 : 0);
      for (let i = 0; i < 2; i++) {
        if (pastSpends[i][cat] > 0) {
          windowSum += pastSpends[i][cat];
          windowCount++;
        }
      }
      
      let avg = 0;
      if (pastCount >= 2) {
        // High confidence from completed prior months
        avg = pastSum / pastCount;
      } else if (windowCount >= 2) {
        // Multi-month activity across the 3-month window ending now
        avg = windowSum / windowCount;
      } else if (pastCount === 1) {
        avg = pastSum;
      } else if (windowCount === 1) {
        avg = windowSum;
      }

      // Baseline fallback from Loan EMI / Recurring Transactions
      if (avg === 0) {
        const catNorm = cat.toLowerCase().replace(/\s*emi\s*$/i, '').trim();
        for (let lName in loanCommitments) {
          const lNorm = lName.toLowerCase().replace(/\s*emi\s*$/i, '').trim();
          if (catNorm === lNorm || cat.toLowerCase().includes(lNorm) || lName.toLowerCase().includes(catNorm)) {
            avg = loanCommitments[lName];
            break;
          }
        }
        if (avg === 0) {
          for (let rName in recCommitments) {
            const rNorm = rName.toLowerCase().replace(/\s*emi\s*$/i, '').trim();
            if (catNorm === rNorm || cat.toLowerCase().includes(rNorm) || rName.toLowerCase().includes(catNorm)) {
              avg = recCommitments[rName];
              break;
            }
          }
        }
      }

      // If still 0 but user has an active spend for this recurring/fixed item, use active spend
      if (avg === 0 && (activeMonthSpend[cat] || 0) > 0) {
        avg = activeMonthSpend[cat];
      }

      threeMonthAverage[cat] = Math.round(avg * 100) / 100;
    });
    
    return {
      activeMonthSpend: activeMonthSpend,
      threeMonthAverage: threeMonthAverage,
      activeMonthLabel: activeMonthStr
    };
  } catch (e) {
    Logger.log('Error in getSmartBudgetData: ' + e.message);
    return { error: e.message };
  }
}




/**
 * Builds a map of category spending for a given month.
 * @param {string} month - YYYY-MM format.
 * @returns {Object} {categoryName: totalSpent, ...}
 * @private
 */
function _getCategorySpendingForMonth(month) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!txSheet || txSheet.getLastRow() < 2) return {};

    const txMaxCols = Math.max(1, txSheet.getLastColumn());
    const data = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, txMaxCols).getValues();
    const spending = {};

    const monthParts = month.split('-');

    const targetYear = parseInt(monthParts[0], 10);
    const targetMonth = parseInt(monthParts[1], 10) - 1; // 0-indexed

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const type = safeToString(row[3]);
      if (type !== 'Expense') return;

      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;
      if (txDate.getFullYear() !== targetYear || txDate.getMonth() !== targetMonth) return;

      const category = safeToString(row[4]);
      const amount = safeToNumber(row[5]);
      spending[category] = (spending[category] || 0) + amount;
    });

    return spending;
  } catch (e) {
    Logger.log('Error in _getCategorySpendingForMonth: ' + e.message);
    return {};
  }
}

/**
 * Creates or updates a budget for a specific category and month.
 * @param {Object} budgetData - {category, monthlyLimit, month, rolloverEnabled}
 * @returns {Object} Result with success flag and message.
 */
function setBudget(budgetData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.BUDGETS);
    if (!sheet) {
      return { success: false, message: 'Budgets sheet not found. Please run Setup All Sheets.' };
    }

    const category = safeToString(budgetData.category).trim();
    const monthlyLimit = safeToNumber(budgetData.monthlyLimit);
    const month = safeToString(budgetData.month) ||
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
    const rolloverEnabled = budgetData.rolloverEnabled || false;

    if (!category) {
      return { success: false, message: 'Category is required.' };
    }
    if (monthlyLimit <= 0) {
      return { success: false, message: 'Monthly limit must be greater than zero.' };
    }

    // Check if budget already exists for this category+month
    if (sheet.getLastRow() >= 2) {
      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
      for (let i = 0; i < data.length; i++) {
        let rowMonth = data[i][3];
        if (Object.prototype.toString.call(rowMonth) === '[object Date]') {
          rowMonth = rowMonth.getFullYear() + '-' + ('0' + (rowMonth.getMonth() + 1)).slice(-2);
        } else {
          rowMonth = safeToString(rowMonth);
        }
        
        if (safeToString(data[i][1]) === category && rowMonth === month) {
          // Update existing budget
          const rowNum = i + 2;
          sheet.getRange(rowNum, 3).setValue(monthlyLimit);
          sheet.getRange(rowNum, 8).setValue(rolloverEnabled);
          invalidateAllCaches();
          return { success: true, message: 'Budget for "' + category + '" updated to ₹' + monthlyLimit.toLocaleString() + '.' };
        }
      }
    }

    // Create new budget
    const budgetId = getNextSequentialId('BGT');
    const createdDate = createDateOnlyForSheet(new Date());
    sheet.appendRow([budgetId, category, monthlyLimit, month, 0, monthlyLimit, 'under', rolloverEnabled, createdDate, getActiveUserEmail()]);

    invalidateAllCaches();
    return { success: true, message: 'Budget for "' + category + '" set to ₹' + monthlyLimit.toLocaleString() + '.' };
  } catch (e) {
    Logger.log('Error in setBudget: ' + e.message);
    return { success: false, message: 'Error setting budget: ' + e.message };
  }
}

/**
 * Deletes a budget by ID.
 * @param {string} budgetId - The budget ID.
 * @returns {Object} Result with success flag and message.
 */
function deleteBudget(budgetId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.BUDGETS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Budgets sheet not found or empty.' };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    const rowIndex = _findRowIndex(data, budgetId, 0);
    if (rowIndex === -1) {
      return { success: false, message: 'Budget not found: ' + budgetId };
    }


    sheet.deleteRow(rowIndex + 2);
    invalidateAllCaches();
    return { success: true, message: 'Budget deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteBudget: ' + e.message);
    return { success: false, message: 'Error deleting budget: ' + e.message };
  }
}


// ========================================================================
//  SAVINGS GOALS
// ========================================================================

/**
 * Retrieves all savings goals with progress calculations.
 * @returns {Object[]} Array of goal objects.
 */
function getSavingsGoals() {
  try {
    return getCachedData('savingsGoals', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
      const uniqueNames = new Set();
      const uniqueData = [];

      data.filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .forEach(function (row) {
          const name = safeToString(row[1]).trim();
          if (!uniqueNames.has(name.toLowerCase())) {
            uniqueNames.add(name.toLowerCase());
            uniqueData.push(row);
          }
        });

      return uniqueData.map(function (row) {
          const targetAmount = safeToNumber(row[2]);
          const currentAmount = safeToNumber(row[3]);
          const progress = targetAmount > 0 ? (currentAmount / targetAmount) * 100 : 0;

          return {
            id: safeToString(row[0]),
            name: safeToString(row[1]),
            targetAmount: targetAmount,
            currentAmount: currentAmount,
            linkedAccountId: safeToString(row[4]),
            deadline: parseAndSerializeDateOnly(row[5]),
            priority: safeToString(row[6]) || 'Medium',
            status: safeToString(row[7]) || 'Active',
            createdDate: parseAndSerializeDateOnly(row[8]),
            icon: safeToString(row[9]) || '🎯',
            progress: Math.round(progress * 100) / 100
          };
        });
    }, 120);
  } catch (e) {
    Logger.log('Error in getSavingsGoals: ' + e.message);
    return [];
  }
}

/**
 * Adds a new savings goal.
 * @param {Object} goalData - Goal details.
 * @returns {Object} Result with success, goalId, and message.
 */
function addSavingsGoal(goalData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
    if (!sheet) {
      return { success: false, message: 'SavingsGoals sheet not found. Please run Setup All Sheets.' };
    }

    const name = safeToString(goalData.name).trim();
    if (!name) {
      return { success: false, message: 'Goal name is required.' };
    }

    // Check for duplicates
    if (sheet.getLastRow() >= 2) {
      const existingData = sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues();
      for (let i = 0; i < existingData.length; i++) {
        if (safeToString(existingData[i][0]).trim().toLowerCase() === name.toLowerCase()) {
          return { success: false, message: 'A savings goal with this name already exists.' };
        }
      }
    }

    const goalId = getNextSequentialId('GOL');
    const targetAmount = safeToNumber(goalData.targetAmount);
    const currentAmount = safeToNumber(goalData.currentAmount);
    const deadline = goalData.deadline ? createDateOnlyForSheet(goalData.deadline) : '';
    const createdDate = createDateOnlyForSheet(new Date());

    sheet.appendRow([
      goalId,
      name,
      targetAmount,
      currentAmount,
      safeToString(goalData.linkedAccountId || ''),
      deadline,
      safeToString(goalData.priority || 'Medium'),
      'Active',
      createdDate,
      safeToString(goalData.icon || '🎯')
    ]);

    invalidateAllCaches();
    return {
      success: true,
      goalId: goalId,
      message: 'Savings goal "' + name + '" created successfully.'
    };
  } catch (e) {
    Logger.log('Error in addSavingsGoal: ' + e.message);
    return { success: false, message: 'Error creating savings goal: ' + e.message };
  }
}

/**
 * Updates an existing savings goal.
 * @param {string} goalId - The goal ID.
 * @param {Object} updatedData - Updated fields.
 * @returns {Object} Result with success flag and message.
 */
function updateSavingsGoal(goalId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
    if (!sheet) return { success: false, message: 'SavingsGoals sheet not found.' };

    if (sheet.getLastRow() < 2) return { success: false, message: 'SavingsGoals sheet is empty.' };
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    const rowIndex = _findRowIndex(data, goalId, 0);
    if (rowIndex === -1) return { success: false, message: 'Goal not found.' };

    const rowNum = rowIndex + 2;

    if (updatedData.name !== undefined) sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.name).trim());
    if (updatedData.targetAmount !== undefined) sheet.getRange(rowNum, 3).setValue(safeToNumber(updatedData.targetAmount));
    if (updatedData.currentAmount !== undefined) sheet.getRange(rowNum, 4).setValue(safeToNumber(updatedData.currentAmount));
    if (updatedData.linkedAccountId !== undefined) sheet.getRange(rowNum, 5).setValue(safeToString(updatedData.linkedAccountId).trim());
    if (updatedData.deadline !== undefined) sheet.getRange(rowNum, 6).setValue(updatedData.deadline ? createDateOnlyForSheet(updatedData.deadline) : '');
    if (updatedData.priority !== undefined) sheet.getRange(rowNum, 7).setValue(safeToString(updatedData.priority).trim());
    if (updatedData.icon !== undefined) sheet.getRange(rowNum, 10).setValue(safeToString(updatedData.icon).trim());

    invalidateAllCaches();
    return { success: true, message: 'Goal updated successfully.' };
  } catch (e) {
    Logger.log('Error in updateSavingsGoal: ' + e.message);
    return { success: false, message: 'Error updating goal: ' + e.message };
  }
}

/**
 * Contributes an amount to a savings goal.
 * @param {string} goalId - The goal ID.
 * @param {number} amount - Amount to contribute.
 * @returns {Object} Result with success flag and message.
 */
function contributeToGoal(goalId, amount) {
  try {
    amount = safeToNumber(amount);
    if (amount <= 0) {
      return { success: false, message: 'Contribution amount must be greater than zero.' };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const goalSheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
    if (!goalSheet || goalSheet.getLastRow() < 2) {
      return { success: false, message: 'SavingsGoals sheet not found or empty.' };
    }

    const goalData = goalSheet.getRange(2, 1, goalSheet.getLastRow() - 1, 10).getValues();
    const goalIndex = _findRowIndex(goalData, goalId, 0);
    if (goalIndex === -1) {
      return { success: false, message: 'Goal not found: ' + goalId };
    }

    const currentAmount = safeToNumber(goalData[goalIndex][3]);
    const newAmount = currentAmount + amount;
    const targetAmount = safeToNumber(goalData[goalIndex][2]);

    goalSheet.getRange(goalIndex + 2, 4).setValue(newAmount);

    // Update status if target reached
    if (newAmount >= targetAmount) {
      goalSheet.getRange(goalIndex + 2, 8).setValue('Completed');
    }

    invalidateAllCaches();
    return { success: true, message: '₹' + amount.toLocaleString() + ' reserved for savings goal.' };
  } catch (e) {
    Logger.log('Error in contributeToGoal: ' + e.message);
    return { success: false, message: 'Error contributing to goal: ' + e.message };
  }
}

/**
 * Deletes a savings goal by ID.
 * @param {string} goalId - The budget ID.
 * @returns {Object} Result with success flag and message.
 */
function deleteSavingsGoal(goalId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'SavingsGoals sheet not found or empty.' };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    const rowIndex = _findRowIndex(data, goalId, 0);
    if (rowIndex === -1) {
      return { success: false, message: 'Goal not found: ' + goalId };
    }

    sheet.deleteRow(rowIndex + 2);
    invalidateAllCaches();
    return { success: true, message: 'Savings goal deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteSavingsGoal: ' + e.message);
    return { success: false, message: 'Error deleting savings goal: ' + e.message };
  }
}

// Bulk duplicate for goals with optional linked records
function duplicateGoals(goalIds, includeLinked) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.SAVINGS_GOALS);
  if (!sheet) return { success: false, message: 'Goals sheet missing' };
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
  const newRows = [];
  goalIds.forEach(id => {
    const rowIdx = _findRowIndex(data, id, 0);
    if (rowIdx === -1) return;
    const original = data[rowIdx];
    const newId = getNextSequentialId('GOL');
    const duplicated = original.slice();
    duplicated[0] = newId; // replace ID
    newRows.push(duplicated);
    if (includeLinked) {
      // Example: duplicate linked schedules – placeholder implementation
      // Real implementation would locate child records and clone them similarly.
    }
  });
  if (newRows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, newRows[0].length).setValues(newRows);
  }
  invalidateAllCaches();
  return { success: true, duplicated: newRows.length };
}


// ========================================================================
//  LOANS
// ========================================================================

/**
 * Retrieves all loans with EMI auto-calculation and progress.
 * @returns {Object[]} Array of loan objects.
 */
function getLoans() {
  try {
    return getCachedData('loans', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.LOANS);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          const principal = safeToNumber(row[3]);
          const interestRate = safeToNumber(row[4]);
          const tenure = safeToNumber(row[5]);
          let emiAmount = safeToNumber(row[6]);
          const remainingBalance = safeToNumber(row[8]);

          // Auto-calculate EMI if not provided
          if ((emiAmount === 0 || isNaN(emiAmount)) && principal > 0 && interestRate > 0 && tenure > 0) {
            emiAmount = _calculateEMI(principal, interestRate, tenure);
          }

          const progress = principal > 0 ? ((principal - remainingBalance) / principal) * 100 : 0;

          return {
            id: safeToString(row[0]),
            name: safeToString(row[1]),
            linkedAccountId: safeToString(row[2]),
            principal: principal,
            interestRate: interestRate,
            tenure: tenure,
            emiAmount: Math.round(emiAmount * 100) / 100,
            startDate: parseAndSerializeDateOnly(row[7]),
            remainingBalance: remainingBalance,
            totalPaid: safeToNumber(row[9]),
            totalInterestPaid: safeToNumber(row[10]),
            status: safeToString(row[11]) || 'Active',
            progress: Math.round(progress * 100) / 100
          };
        });
    }, 120);
  } catch (e) {
    Logger.log('Error in getLoans: ' + e.message);
    return [];
  }
}

/**
 * Calculates EMI using the standard formula.
 * EMI = P × r × (1 + r)^n / ((1 + r)^n - 1)
 * where r = annual rate / 12 / 100, n = tenure in months.
 * @param {number} principal - Loan principal amount.
 * @param {number} annualRate - Annual interest rate (percentage).
 * @param {number} tenureMonths - Tenure in months.
 * @returns {number} Monthly EMI amount.
 * @private
 */
function _calculateEMI(principal, annualRate, tenureMonths) {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualRate <= 0) return principal / tenureMonths;

  const r = annualRate / 12 / 100;
  const n = tenureMonths;
  const powerTerm = Math.pow(1 + r, n);
  return (principal * r * powerTerm) / (powerTerm - 1);
}

/**
 * Adds a new loan.
 * @param {Object} loanData - Loan details.
 * @returns {Object} Result with success, loanId, and message.
 */
function addLoan(loanData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet) {
      return { success: false, message: 'Loans sheet not found. Please run Setup All Sheets.' };
    }

    const name = safeToString(loanData.name).trim();
    if (!name) {
      return { success: false, message: 'Loan name is required.' };
    }

    const principal = safeToNumber(loanData.principal);
    const interestRate = safeToNumber(loanData.interestRate);
    const tenure = safeToNumber(loanData.tenure);
    let emiAmount = safeToNumber(loanData.emiAmount);

    // Auto-calculate EMI if not provided
    if ((emiAmount === 0 || isNaN(emiAmount)) && principal > 0 && interestRate > 0 && tenure > 0) {
      emiAmount = _calculateEMI(principal, interestRate, tenure);
    }

    const loanId = getNextSequentialId('LON');
    const startDate = loanData.startDate ? createDateOnlyForSheet(loanData.startDate) : createDateOnlyForSheet(new Date());

    sheet.appendRow([
      loanId,
      name,
      safeToString(loanData.linkedAccountId || ''),
      principal,
      interestRate,
      tenure,
      Math.round(emiAmount * 100) / 100,
      startDate,
      principal,   // remainingBalance = principal initially
      0,           // totalPaid
      0,           // totalInterestPaid
      'Active'
    ]);

    invalidateAllCaches();
    return {
      success: true,
      loanId: loanId,
      message: 'Loan "' + name + '" added. EMI: ₹' + Math.round(emiAmount).toLocaleString()
    };
  } catch (e) {
    Logger.log('Error in addLoan: ' + e.message);
    return { success: false, message: 'Error adding loan: ' + e.message };
  }
}

/**
 * Records an EMI payment, splitting it into interest and principal,
 * and updates the loan balance.
 * @param {Object} paymentData - {loanId, date, accountId, interestAmount}
 * @returns {Object} Result with success flag and message.
 */
function recordEMIPayment(paymentData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet) return { success: false, message: 'Loans sheet not found.' };

    const data = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 12).getValues();
    const rowIndex = _findRowIndex(data, paymentData.loanId, 0);
    if (rowIndex === -1) return { success: false, message: 'Loan not found.' };

    const rowNum = rowIndex + 2;
    const loanRow = data[rowIndex];
    const loanName = safeToString(loanRow[1]);
    const emiAmount = (paymentData.emiAmount && safeToNumber(paymentData.emiAmount) > 0)
      ? safeToNumber(paymentData.emiAmount)
      : safeToNumber(loanRow[6]);
    let remainingBalance = safeToNumber(loanRow[8]);
    let totalPaid = safeToNumber(loanRow[9]);
    let totalInterestPaid = safeToNumber(loanRow[10]);
    let status = safeToString(loanRow[11]);

    if (status !== 'Active') {
      return { success: false, message: 'Cannot record payment for a non-active loan.' };
    }

    const interestAmount = safeToNumber(paymentData.interestAmount);
    let principalRepayment = emiAmount - interestAmount;
    if (principalRepayment < 0) principalRepayment = 0;

    // Update Loan Sheet (Reducing balance: new balance = old balance - principal reduction)
    remainingBalance = Math.max(0, remainingBalance - principalRepayment);
    totalPaid += emiAmount;
    totalInterestPaid += interestAmount;

    if (remainingBalance <= 0) {
      remainingBalance = 0;
      status = 'Settled';
    }

    if (paymentData.emiAmount && safeToNumber(paymentData.emiAmount) > 0) {
      sheet.getRange(rowNum, 7).setValue(emiAmount);
    }
    sheet.getRange(rowNum, 9).setValue(remainingBalance);
    sheet.getRange(rowNum, 10).setValue(totalPaid);
    sheet.getRange(rowNum, 11).setValue(totalInterestPaid);
    sheet.getRange(rowNum, 12).setValue(status);
    
    if (paymentData.newInterestRate && paymentData.newInterestRate > 0) {
      sheet.getRange(rowNum, 5).setValue(paymentData.newInterestRate);
    }

    let messages = [];

    // 1. Interest Payment Transaction
    if (interestAmount > 0) {
      const interestResult = addTransaction({
        accountId: paymentData.accountId,
        date: paymentData.date,
        type: 'Expense',
        category: 'Loan Interest',
        amount: interestAmount,
        description: 'Interest payment for ' + loanName
      });
      if (!interestResult.success) messages.push('Interest transaction failed: ' + interestResult.message);
    }

    // 2. Principal Repayment Transaction
    if (principalRepayment > 0) {
      const principalResult = addTransaction({
        accountId: paymentData.accountId,
        date: paymentData.date,
        type: 'Expense',
        category: 'Loan Principal',
        amount: principalRepayment,
        description: 'Principal repayment for ' + loanName
      });
      if (!principalResult.success) messages.push('Principal transaction failed: ' + principalResult.message);
    }

    invalidateAllCaches();

    if (messages.length > 0) {
      return { success: true, message: 'Payment recorded, but some errors occurred: ' + messages.join(', ') };
    }
    
    return { success: true, message: 'EMI Payment of ₹' + emiAmount.toLocaleString() + ' recorded.' };

  } catch (e) {
    Logger.log('Error in recordEMIPayment: ' + e.message);
    return { success: false, message: 'Error recording EMI payment: ' + e.message };
  }
}

/**
 * Records an additional/partial payment towards loan principal.
 * Deducts directly from remaining balance without any interest.
 * @param {Object} paymentData - {loanId, date, accountId, amount, notes}
 * @returns {Object} Result with success flag and message.
 */
function recordLoanAdditionalPayment(paymentData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet) return { success: false, message: 'Loans sheet not found.' };

    const data = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 12).getValues();
    const rowIndex = _findRowIndex(data, paymentData.loanId, 0);
    if (rowIndex === -1) return { success: false, message: 'Loan not found.' };

    const rowNum = rowIndex + 2;
    const loanRow = data[rowIndex];
    const loanName = safeToString(loanRow[1]);
    let remainingBalance = safeToNumber(loanRow[8]);
    let totalPaid = safeToNumber(loanRow[9]);
    let status = safeToString(loanRow[11]);

    if (status !== 'Active') {
      return { success: false, message: 'Cannot record payment for a non-active loan.' };
    }

    const amount = safeToNumber(paymentData.amount);
    if (amount <= 0) {
      return { success: false, message: 'Payment amount must be greater than zero.' };
    }

    if (amount > remainingBalance) {
      return { success: false, message: 'Payment amount (₹' + amount.toLocaleString() + ') cannot exceed remaining balance (₹' + remainingBalance.toLocaleString() + ').' };
    }

    // Direct principal reduction without interest
    remainingBalance = Math.max(0, remainingBalance - amount);
    totalPaid += amount;

    if (remainingBalance <= 0) {
      remainingBalance = 0;
      status = 'Settled';
    }

    sheet.getRange(rowNum, 9).setValue(remainingBalance);
    sheet.getRange(rowNum, 10).setValue(totalPaid);
    sheet.getRange(rowNum, 12).setValue(status);

    let messages = [];

    // Record Principal Repayment Transaction in user's source account
    const desc = paymentData.notes ? safeToString(paymentData.notes).trim() : ('Additional principal payment for ' + loanName);
    const principalResult = addTransaction({
      accountId: paymentData.accountId,
      date: paymentData.date,
      type: 'Expense',
      category: 'Loan Principal',
      amount: amount,
      description: desc
    });
    if (!principalResult.success) {
      messages.push('Account transaction failed: ' + principalResult.message);
    }

    invalidateAllCaches();

    if (messages.length > 0) {
      return { success: true, message: 'Principal reduced, but transaction error: ' + messages.join(', ') };
    }

    return { 
      success: true, 
      message: 'Additional payment of ₹' + amount.toLocaleString() + ' recorded directly towards principal.' 
    };

  } catch (e) {
    Logger.log('Error in recordLoanAdditionalPayment: ' + e.message);
    return { success: false, message: 'Error recording additional payment: ' + e.message };
  }
}

/**
 * Calculates the full amortization schedule for a loan.
 * Dynamically bases schedule on current outstanding principal balance and active EMI.
 * @param {string} loanId - The loan ID.
 * @returns {Object[]} Array of {month, emi, principal, interest, balance} for each month.
 */
function getAmortizationSchedule(loanId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    const rowIndex = _findRowIndex(data, loanId, 0);
    if (rowIndex === -1) return [];

    const principal = safeToNumber(data[rowIndex][3]);
    const annualRate = safeToNumber(data[rowIndex][4]);
    const tenure = safeToNumber(data[rowIndex][5]);
    const storedEmi = safeToNumber(data[rowIndex][6]);
    const remainingBalance = safeToNumber(data[rowIndex][8]);

    // Use current remaining balance if active loan has a remaining balance
    const startBalance = (remainingBalance > 0) ? remainingBalance : principal;
    if (startBalance <= 0 || annualRate <= 0) return [];

    const r = annualRate / 12 / 100;
    let emi = storedEmi;
    if (emi <= startBalance * r) {
      emi = _calculateEMI(startBalance, annualRate, tenure > 0 ? tenure : 120);
    }
    if (emi <= 0) return [];

    const schedule = [];
    let balance = startBalance;
    let month = 1;
    const maxMonths = 600;

    while (balance > 0.01 && month <= maxMonths) {
      const interestPortion = balance * r;
      let principalPortion = emi - interestPortion;
      let actualEmi = emi;

      if (principalPortion >= balance) {
        principalPortion = balance;
        actualEmi = principalPortion + interestPortion;
        balance = 0;
      } else {
        balance -= principalPortion;
      }

      schedule.push({
        month: month,
        emi: Math.round(actualEmi * 100) / 100,
        principal: Math.round(principalPortion * 100) / 100,
        interest: Math.round(interestPortion * 100) / 100,
        balance: Math.round(Math.max(0, balance) * 100) / 100
      });

      month++;
      if (balance <= 0) break;
    }

    return schedule;
  } catch (e) {
    Logger.log('Error in getAmortizationSchedule: ' + e.message);
    return [];
  }
}

/**
 * Simulates the impact of a one-time prepayment on a loan.
 * @param {string} loanId - The loan ID.
 * @param {number} extraAmount - The prepayment amount.
 * @returns {Object} Impact analysis including months saved and interest saved.
 */
function simulatePrepayment(loanId, extraAmount) {
  try {
    extraAmount = safeToNumber(extraAmount);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { monthsSaved: 0, interestSaved: 0 };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    const rowIndex = _findRowIndex(data, loanId, 0);
    if (rowIndex === -1) return { monthsSaved: 0, interestSaved: 0 };

    const principal = safeToNumber(data[rowIndex][3]);
    const annualRate = safeToNumber(data[rowIndex][4]);
    const originalTenure = safeToNumber(data[rowIndex][5]);
    const remainingBalance = safeToNumber(data[rowIndex][8]);

    if (principal <= 0 || originalTenure <= 0) {
      return { monthsSaved: 0, interestSaved: 0 };
    }

    const r = annualRate / 12 / 100;
    const emi = _calculateEMI(principal, annualRate, originalTenure);

    // Calculate original total interest
    let originalTotalInterest = 0;
    let balanceOriginal = remainingBalance;
    let originalMonths = 0;
    while (balanceOriginal > 0 && originalMonths < originalTenure * 2) {
      const interest = balanceOriginal * r;
      originalTotalInterest += interest;
      const principalPart = emi - interest;
      balanceOriginal -= principalPart;
      originalMonths++;
      if (balanceOriginal <= 0) break;
    }

    // Calculate with prepayment
    let newBalance = remainingBalance - extraAmount;
    if (newBalance <= 0) {
      return {
        monthsSaved: originalMonths,
        interestSaved: Math.round(originalTotalInterest * 100) / 100,
        newTenure: 0,
        originalTenure: originalMonths,
        originalTotalInterest: Math.round(originalTotalInterest * 100) / 100,
        newTotalInterest: 0
      };
    }

    let newTotalInterest = 0;
    let newMonths = 0;
    while (newBalance > 0 && newMonths < originalTenure * 2) {
      const interest = newBalance * r;
      newTotalInterest += interest;
      const principalPart = emi - interest;
      newBalance -= principalPart;
      newMonths++;
      if (newBalance <= 0) break;
    }

    return {
      monthsSaved: originalMonths - newMonths,
      interestSaved: Math.round((originalTotalInterest - newTotalInterest) * 100) / 100,
      newTenure: newMonths,
      originalTenure: originalMonths,
      originalTotalInterest: Math.round(originalTotalInterest * 100) / 100,
      newTotalInterest: Math.round(newTotalInterest * 100) / 100
    };
  } catch (e) {
    Logger.log('Error in simulatePrepayment: ' + e.message);
    return { monthsSaved: 0, interestSaved: 0, error: e.message };
  }
}

/**
 * Deletes a loan by ID.
 * @param {string} loanId - The loan ID.
 * @returns {Object} Result with success flag and message.
 */
function deleteLoan(loanId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: false, message: 'Loans sheet not found or empty.' };
    }

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    const rowIndex = _findRowIndex(data, loanId, 0);
    if (rowIndex === -1) {
      return { success: false, message: 'Loan not found: ' + loanId };
    }

    sheet.deleteRow(rowIndex + 2);
    invalidateAllCaches();
    return { success: true, message: 'Loan deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteLoan: ' + e.message);
    return { success: false, message: 'Error deleting loan: ' + e.message };
  }
}


// ========================================================================


// ========================================================================
//  REPORTS
// ========================================================================

/**
 * Returns income vs expense history for the last N months.
 * @param {number} [months=6] - Number of months to include.
 * @returns {Object[]} Array of {month, income, expense, savings} per month.
 */
function getIncomeVsExpenseHistory(startDateStr, endDateStr, groupBy) {
  try {
    groupBy = groupBy || 'month';
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const tz = Session.getScriptTimeZone();

    const monthMap = {};
    const now = new Date();
    
    let start, end;
    if (groupBy === 'day') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
      end = endDateStr ? parseDateOnly(endDateStr) : now;
    } else if (groupBy === 'week') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
      end = endDateStr ? parseDateOnly(endDateStr) : now;
    } else if (groupBy === 'year') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear() - 5, 0, 1);
      end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), 11, 31);
    } else {
      // Month
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth() - 5, 1);
      end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
    }
    
    const tempDate = new Date(start.getTime());

    while (tempDate <= end) {
      let key, label;
      if (groupBy === 'day') {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
        label = Utilities.formatDate(tempDate, tz, 'dd MMM');
        tempDate.setDate(tempDate.getDate() + 1);
      } else if (groupBy === 'week') {
        // Simple week grouping: year-weeknumber
        const day = tempDate.getDay();
        const diff = tempDate.getDate() - day + (day === 0 ? -6 : 1); // get Monday
        const mon = new Date(tempDate.setDate(diff));
        key = Utilities.formatDate(mon, tz, 'yyyy-MM-dd');
        label = 'Wk ' + Utilities.formatDate(mon, tz, 'dd MMM');
        tempDate.setDate(tempDate.getDate() + 7);
      } else if (groupBy === 'year') {
        key = Utilities.formatDate(tempDate, tz, 'yyyy');
        label = key;
        tempDate.setFullYear(tempDate.getFullYear() + 1);
        tempDate.setMonth(0); tempDate.setDate(1);
      } else {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM');
        label = Utilities.formatDate(tempDate, tz, 'MMM-yy');
        tempDate.setMonth(tempDate.getMonth() + 1);
        tempDate.setDate(1);
      }
      monthMap[key] = { month: label, income: 0, expense: 0, savings: 0 };
    }

    // Aggregate transactions
    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate || txDate < start || txDate > end) return;

      let key;
      if (groupBy === 'day') {
        key = Utilities.formatDate(txDate, tz, 'yyyy-MM-dd');
      } else if (groupBy === 'week') {
        const d = new Date(txDate.getTime());
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const mon = new Date(d.setDate(diff));
        key = Utilities.formatDate(mon, tz, 'yyyy-MM-dd');
      } else if (groupBy === 'year') {
        key = Utilities.formatDate(txDate, tz, 'yyyy');
      } else {
        key = Utilities.formatDate(txDate, tz, 'yyyy-MM');
      }

      if (!monthMap[key]) return;

      const type = safeToString(row[3]);
      const category = safeToString(row[4]);
      const amount = safeToNumber(row[5]);
      const description = safeToString(row[6]);

      // Exclude opening balance from regular income/expense history
      if (isOpeningBalanceTx(category, description)) return;
      // Note: We no longer exclude Investment/Liability categories so they match the total expense exactly

      if (type === 'Income') {
        monthMap[key].income += amount;
      } else if (type === 'Expense') {
        monthMap[key].expense += amount;
      }
    });


    // Calculate savings and round, then sort descending
    const result = [];
    const keys = Object.keys(monthMap).sort().reverse();
    keys.forEach(function (key) {
      const entry = monthMap[key];
      entry.income = Math.round(entry.income * 100) / 100;
      entry.expense = Math.round(entry.expense * 100) / 100;
      entry.savings = Math.round((entry.income - entry.expense) * 100) / 100;
      result.push(entry);
    });

    return result;
  } catch (e) {
    Logger.log('Error in getIncomeVsExpenseHistory: ' + e.message);
    return [];
  }
}

/**
 * Returns monthly cash flow data for the last N months.
 * @param {number} [months=6] - Number of months.
 * @returns {Object[]} Array of {month, inflow, outflow, net}.
 */
function getCashFlowData(startDateStr, endDateStr, grouping) {
  try {
    grouping = grouping || 'monthly';
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const tz = Session.getScriptTimeZone();

    const now = new Date();
    let start = startDateStr ? parseDateOnly(startDateStr) : null;
    let end = endDateStr ? parseDateOnly(endDateStr) : now;

    if (!start) {
      if (grouping === 'daily') start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
      else if (grouping === 'weekly') start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 83);
      else if (grouping === 'yearly') start = new Date(now.getFullYear() - 2, 0, 1);
      else start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    }

    start.setHours(0,0,0,0);
    end.setHours(0,0,0,0);

    let startDate;
    if (grouping === 'daily') {
      startDate = new Date(start.getTime());
    } else if (grouping === 'weekly') {
      startDate = new Date(start.getFullYear(), start.getMonth(), start.getDate() - start.getDay());
    } else if (grouping === 'yearly') {
      startDate = new Date(start.getFullYear(), 0, 1);
    } else {
      startDate = new Date(start.getFullYear(), start.getMonth(), 1);
    }
    
    let runningBalance = 0;
    getAccounts().forEach(function(acc) {
      if (['Credit Card', 'Loan'].indexOf(acc.type) >= 0) {
        runningBalance -= Math.abs(acc.openingBalance);
      } else {
        runningBalance += acc.openingBalance;
      }
    });

    const periodMap = {};
    const tempDate = new Date(startDate.getTime());
    const endLimit = new Date(end.getTime());

    while (tempDate <= endLimit) {
      let key, label, nextDate;
      if (grouping === 'daily') {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
        label = Utilities.formatDate(tempDate, tz, 'dd MMM');
        nextDate = new Date(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate() + 1);
      } else if (grouping === 'weekly') {
        const weekEnd = new Date(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate() + 6);
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
        label = Utilities.formatDate(tempDate, tz, 'dd MMM') + ' - ' + Utilities.formatDate(weekEnd, tz, 'dd MMM');
        nextDate = new Date(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate() + 7);
      } else if (grouping === 'yearly') {
        key = tempDate.getFullYear().toString();
        label = key;
        nextDate = new Date(tempDate.getFullYear() + 1, 0, 1);
      } else {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM');
        label = Utilities.formatDate(tempDate, tz, 'MMM-yy');
        nextDate = new Date(tempDate.getFullYear(), tempDate.getMonth() + 1, 1);
      }
      
      periodMap[key] = { month: label, inflow: 0, outflow: 0, net: 0, opening: 0, closing: 0, startMs: tempDate.getTime(), endMs: nextDate.getTime() - 1 };
      tempDate.setTime(nextDate.getTime());
    }

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;

      const type = safeToString(row[3]);
      const amount = safeToNumber(row[5]);
      const txTime = txDate.getTime();

      if (txTime < startDate.getTime()) {
        if (type === 'Income') runningBalance += amount;
        else if (type === 'Expense') runningBalance -= amount;
        return;
      }

      // Find correct period bucket
      let foundKey = null;
      for (const key in periodMap) {
        const p = periodMap[key];
        if (txTime >= p.startMs && txTime <= p.endMs) {
          foundKey = key;
          break;
        }
      }

      if (foundKey) {
        if (type === 'Income') {
          periodMap[foundKey].inflow += amount;
        } else if (type === 'Expense') {
          periodMap[foundKey].outflow += amount;
        }
      }
    });

    const result = [];
    const keys = Object.keys(periodMap).sort();
    keys.forEach(function (key) {
      const entry = periodMap[key];
      entry.opening = Math.round(runningBalance * 100) / 100;
      entry.inflow = Math.round(entry.inflow * 100) / 100;
      entry.outflow = Math.round(entry.outflow * 100) / 100;
      entry.net = Math.round((entry.inflow - entry.outflow) * 100) / 100;
      runningBalance += entry.net;
      entry.closing = Math.round(runningBalance * 100) / 100;
      result.push({ month: entry.month, opening: entry.opening, inflow: entry.inflow, outflow: entry.outflow, net: entry.net, closing: entry.closing });
    });

    return result;
  } catch (e) {
    Logger.log('Error in getCashFlowData: ' + e.message);
    return [];
  }
}


// ========================================================================
//  NET WORTH
// ========================================================================

/**
 * Retrieves net worth history snapshots.
 * If the NetWorthHistory sheet has data, returns it.
 * Otherwise, calculates from current accounts.
 * @param {number} [months=12] - Number of months of history.
 * @returns {Object[]} Array of {date, totalAssets, totalLiabilities, netWorth}.
 */
function getNetWorthHistory(months) {
  try {
    months = months || 12;
    const tz = Session.getScriptTimeZone();

    return getCachedData('netWorthHistory', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.NET_WORTH_HISTORY);

      if (sheet && sheet.getLastRow() >= 2) {
        const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();
        const result = data
          .filter(function (row) { return row[0] !== '' && row[0] !== null; })
          .map(function (row) {
            const snapshotDate = parseDateOnly(row[0]);
            return {
              date: snapshotDate ? Utilities.formatDate(snapshotDate, tz, 'MMM-yy') : '',
              totalAssets: safeToNumber(row[1]),
              totalLiabilities: safeToNumber(row[2]),
              netWorth: safeToNumber(row[3])
            };
          })
          .filter(function (item) { return item.date !== ''; });

        if (result.length >= 2) {
          // Return last N months
          return result.slice(-months);
        }
      }

      // FALLBACK: Dynamically reconstruct monthly net worth history from Transactions and Accounts
      const accounts = getAccounts();
      if (!accounts || accounts.length === 0) return [];

      const txSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
      const txData = (txSheet && txSheet.getLastRow() >= 2)
        ? txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 12).getValues()
        : [];

      // Determine the range of months to reconstruct (last N months up to current month)
      const now = new Date();
      const monthsList = [];
      const tempDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
      const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      while (tempDate <= endMonth) {
        monthsList.push(new Date(tempDate.getFullYear(), tempDate.getMonth(), 1));
        tempDate.setMonth(tempDate.getMonth() + 1);
      }

      // Filter and parse transactions
      const parsedTransactions = txData
        .map(function (row) {
          return {
            accountId: safeToString(row[1]),
            date: parseDateOnly(row[2]),
            type: safeToString(row[3]),
            amount: safeToNumber(row[5]),
            toAccountId: safeToString(row[8]),
            transferType: safeToString(row[10])
          };
        })
        .filter(function (tx) { return tx.date !== null; });

      const liabilityTypes = ['Credit Card', 'Loan'];
      const historyResult = [];

      monthsList.forEach(function (monthStart) {
        const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59, 999);

        // Copy current balances
        const balancesAtMonthEnd = {};
        accounts.forEach(function (acc) {
          balancesAtMonthEnd[acc.id] = acc.currentBalance;
        });

        // Subtract all transactions that occurred AFTER monthEnd to go back in time
        parsedTransactions.forEach(function (tx) {
          if (tx.date > monthEnd) {
            const amt = tx.amount;
            if (tx.type === 'Income') {
              if (balancesAtMonthEnd[tx.accountId] !== undefined) {
                balancesAtMonthEnd[tx.accountId] -= amt;
              }
            } else if (tx.type === 'Expense') {
              if (balancesAtMonthEnd[tx.accountId] !== undefined) {
                balancesAtMonthEnd[tx.accountId] += amt;
              }
            } else if (tx.type === 'Transfer') {
              if (tx.transferType === 'account') {
                if (balancesAtMonthEnd[tx.accountId] !== undefined) {
                  balancesAtMonthEnd[tx.accountId] += amt;
                }
                if (balancesAtMonthEnd[tx.toAccountId] !== undefined) {
                  balancesAtMonthEnd[tx.toAccountId] -= amt;
                }
              } else if (tx.transferType === 'FromExternal') {
                if (balancesAtMonthEnd[tx.accountId] !== undefined) {
                  balancesAtMonthEnd[tx.accountId] -= amt;
                }
              } else {
                if (balancesAtMonthEnd[tx.accountId] !== undefined) {
                  balancesAtMonthEnd[tx.accountId] += amt;
                }
              }
            }
          }
        });

        // Sum assets and liabilities at monthEnd
        let monthAssets = 0;
        let monthLiabilities = 0;

        accounts.forEach(function (acc) {
          const bal = balancesAtMonthEnd[acc.id];
          if (liabilityTypes.indexOf(acc.type) >= 0) {
            monthLiabilities += Math.abs(bal);
          } else {
            monthAssets += bal;
          }
        });

        historyResult.push({
          date: Utilities.formatDate(monthStart, tz, 'MMM-yy'),
          totalAssets: Math.round(monthAssets * 100) / 100,
          totalLiabilities: Math.round(monthLiabilities * 100) / 100,
          netWorth: Math.round((monthAssets - monthLiabilities) * 100) / 100
        });
      });

      return historyResult;
    }, 120);
  } catch (e) {
    Logger.log('Error in getNetWorthHistory: ' + e.message);
    return [];
  }
}

/**
 * Takes a current net worth snapshot and appends it to the NetWorthHistory sheet.
 * Can be called manually or by a time-driven trigger.
 */
function takeNetWorthSnapshot() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.NET_WORTH_HISTORY);
    if (!sheet) {
      Logger.log('NetWorthHistory sheet not found.');
      return;
    }

    const accounts = getAccounts();
    const liabilityTypes = ['Credit Card', 'Loan'];
    let totalAssets = 0;
    let totalLiabilities = 0;

    accounts.forEach(function (acc) {
      if (liabilityTypes.indexOf(acc.type) >= 0) {
        totalLiabilities += Math.abs(acc.currentBalance);
      } else {
        totalAssets += acc.currentBalance;
      }
    });

    const netWorth = totalAssets - totalLiabilities;
    const snapshotDate = createDateOnlyForSheet(new Date());

    // Calculate monthly change from previous snapshot
    let monthlyChange = 0;
    let growthPercent = 0;
    if (sheet.getLastRow() >= 2) {
      const lastRow = sheet.getRange(sheet.getLastRow(), 1, 1, 4).getValues()[0];
      const prevNetWorth = safeToNumber(lastRow[3]);
      monthlyChange = netWorth - prevNetWorth;
      growthPercent = prevNetWorth !== 0 ? (monthlyChange / Math.abs(prevNetWorth)) * 100 : 0;
    }

    sheet.appendRow([
      snapshotDate,
      Math.round(totalAssets * 100) / 100,
      Math.round(totalLiabilities * 100) / 100,
      Math.round(netWorth * 100) / 100,
      Math.round(monthlyChange * 100) / 100,
      Math.round(growthPercent * 100) / 100
    ]);

    invalidateAllCaches();
    Logger.log('Net worth snapshot taken: ₹' + Math.round(netWorth));
  } catch (e) {
    Logger.log('Error in takeNetWorthSnapshot: ' + e.message);
  }
}


// ========================================================================
//  INSIGHTS
// ========================================================================

/**
 * Analyzes financial data and returns contextual tips, warnings, and achievements.
 * @returns {Object[]} Array of {type, message, icon} insight objects.
 */
function generateInsights() {
  try {
    const insights = [];
    const tz = Session.getScriptTimeZone();
    const now = new Date();
    const currentMonth = Utilities.formatDate(now, tz, 'yyyy-MM');

    // --- Get required data ---
    const summary = getTransactionSummary();
    const budgets = getBudgets(currentMonth);
    const goals = getSavingsGoals();


    // --- 1. Savings rate check ---
    if (summary.totalIncome > 0) {
      const savingsRate = ((summary.totalIncome - summary.totalExpenses) / summary.totalIncome) * 100;
      if (savingsRate >= 30) {
        insights.push({
          type: 'achievement',
          message: '🏆 Amazing! Your savings rate is ' + Math.round(savingsRate) + '% this month. Keep it up!',
          icon: '🏆'
        });
      } else if (savingsRate >= 20) {
        insights.push({
          type: 'tip',
          message: '💡 Good job! Your savings rate is ' + Math.round(savingsRate) + '%. Try to push it above 30%.',
          icon: '💡'
        });
      } else if (savingsRate >= 0) {
        insights.push({
          type: 'warning',
          message: '⚠️ Your savings rate is only ' + Math.round(savingsRate) + '% this month. Consider cutting non-essential expenses.',
          icon: '⚠️'
        });
      } else {
        insights.push({
          type: 'alert',
          message: '🚨 You are spending more than you earn this month! Review your expenses immediately.',
          icon: '🚨'
        });
      }
    }

    // --- 2. Spending vs last month ---
    try {
      const history = getIncomeVsExpenseHistory(2);
      if (history.length >= 2) {
        const thisMonth = history[history.length - 1];
        const lastMonth = history[history.length - 2];
        if (lastMonth.expense > 0) {
          const changePercent = ((thisMonth.expense - lastMonth.expense) / lastMonth.expense) * 100;
          if (changePercent > 20) {
            insights.push({
              type: 'warning',
              message: '📈 Your spending is up ' + Math.round(changePercent) + '% compared to last month.',
              icon: '📈'
            });
          } else if (changePercent < -10) {
            insights.push({
              type: 'achievement',
              message: '📉 Great! Spending is down ' + Math.abs(Math.round(changePercent)) + '% from last month.',
              icon: '📉'
            });
          }
        }
      }
    } catch (histErr) {
      Logger.log('Insight history error: ' + histErr.message);
    }


    // --- 4. Budget status ---
    const overBudgets = budgets.filter(function (b) { return b.status === 'over'; });
    const warningBudgets = budgets.filter(function (b) { return b.status === 'warning'; });

    if (overBudgets.length > 0) {
      insights.push({
        type: 'alert',
        message: '🚫 ' + overBudgets.length + ' budget(s) exceeded: ' + overBudgets.map(function (b) { return b.category; }).join(', ') + '.',
        icon: '🚫'
      });
    }
    if (warningBudgets.length > 0) {
      insights.push({
        type: 'warning',
        message: '⚡ ' + warningBudgets.length + ' budget(s) above 80%: ' + warningBudgets.map(function (b) { return b.category; }).join(', ') + '.',
        icon: '⚡'
      });
    }

    // --- 5. Goal progress ---
    const activeGoals = goals.filter(function (g) { return g.status === 'Active'; });
    const completedGoals = goals.filter(function (g) { return g.status === 'Completed'; });

    if (completedGoals.length > 0) {
      insights.push({
        type: 'achievement',
        message: '🎉 Congratulations! You have completed ' + completedGoals.length + ' savings goal(s)!',
        icon: '🎉'
      });
    }

    activeGoals.forEach(function (goal) {
      if (goal.deadline) {
        const deadline = parseDateOnly(goal.deadline);
        if (deadline) {
          const daysLeft = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          if (daysLeft <= 30 && goal.progress < 80) {
            insights.push({
              type: 'warning',
              message: '⏰ Goal "' + goal.name + '" is only ' + Math.round(goal.progress) + '% complete with ' + daysLeft + ' days left.',
              icon: '⏰'
            });
          }
        }
      }
    });

    // --- 6. No transactions yet ---
    if (summary.incomeCount === 0 && summary.expenseCount === 0) {
      insights.push({
        type: 'tip',
        message: '📝 No transactions recorded this month yet. Start tracking your finances!',
        icon: '📝'
      });
    }

    return insights;
  } catch (e) {
    Logger.log('Error in generateInsights: ' + e.message);
    return [{
      type: 'tip',
      message: '💡 Start adding transactions to see personalized financial insights.',
      icon: '💡'
    }];
  }
}


// ========================================================================
//  UTILITY FUNCTIONS
// ========================================================================

/**
 * Prompts the user to set a custom authoritative Web App URL.
 */
function setWebAppUrlPrompt() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'Set Web App URL',
    'Enter the correct Web App URL for your latest deployment:\\n(Leave blank to clear and use auto-detect)',
    ui.ButtonSet.OK_CANCEL
  );

  if (response.getSelectedButton() === ui.Button.OK) {
    const url = response.getResponseText().trim();
    if (url === '') {
      PropertiesService.getDocumentProperties().deleteProperty('WEB_APP_URL');
      ui.alert('Custom Web App URL cleared. The script will now attempt to auto-detect the URL.');
    } else if (url.startsWith('https://script.google.com/')) {
      PropertiesService.getDocumentProperties().setProperty('WEB_APP_URL', url);
      ui.alert('Web App URL updated successfully!\\n\\n' + url);
    } else {
      ui.alert('Invalid URL. Please enter a valid Google Apps Script Web App URL.');
    }
  }
}

/**
 * Returns the deployed web app URL.
 * @returns {Object} {success, url}
 */
function getWebAppUrl() {
  try {
    // 1. Check Document Properties (allows user to update it via the custom menu)
    const savedUrl = PropertiesService.getDocumentProperties().getProperty('WEB_APP_URL');
    if (savedUrl) {
      return { success: true, url: savedUrl };
    }
    
    // 2. Fallback to the hardcoded authoritative URL (from CONSTANTS)
    if (typeof AUTHORITATIVE_WEB_APP_URL !== 'undefined' && AUTHORITATIVE_WEB_APP_URL) {
      return { success: true, url: AUTHORITATIVE_WEB_APP_URL };
    }
    
    // 3. Absolute fallback to ScriptApp's auto-detection (can sometimes return deprecated URLs)
    const autoUrl = ScriptApp.getService().getUrl();
    if (autoUrl) {
      return { success: true, url: autoUrl };
    }
    
    return { success: false, url: '' };
  } catch (e) {
    Logger.log('Error getting web app URL: ' + e.message);
    return { success: false, url: '', error: e.message };
  }
}

/**
 * Adds sample accounts and transactions for demonstration.
 */
function addSampleData() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Add sample tags
    const tagsSheet = ss.getSheetByName(SHEET_NAMES.TAGS);
    if (tagsSheet && tagsSheet.getLastRow() === 1) {
      tagsSheet.appendRow(['TAG001', 'Needs', '#4caf50']);
      tagsSheet.appendRow(['TAG002', 'Wants', '#ff9800']);
      tagsSheet.appendRow(['TAG003', 'TaxDeductible', '#2196f3']);
      tagsSheet.appendRow(['TAG004', 'Urgent', '#f44336']);
    }

    // Add categorization rules
    const rulesSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIZATION_RULES);
    if (rulesSheet && rulesSheet.getLastRow() === 1) {
      rulesSheet.appendRow(['RUL001', 'zomato', 'Food & Dining']);
      rulesSheet.appendRow(['RUL002', 'amazon', 'Shopping']);
      rulesSheet.appendRow(['RUL003', 'uber', 'Transportation']);
      rulesSheet.appendRow(['RUL004', 'netflix', 'Entertainment']);
    }

    // Add sample accounts
    const acc1 = addAccount({ name: 'HDFC Savings', type: 'Savings Account', openingBalance: 50000 });
    const acc2 = addAccount({ name: 'ICICI Savings', type: 'Savings Account', openingBalance: 25000 });
    const acc3 = addAccount({ name: 'HDFC Credit Card', type: 'Credit Card', openingBalance: 0 });
    const acc4 = addAccount({ name: 'Paytm Wallet', type: 'Wallet', openingBalance: 2000 });

    if (!acc1.success || !acc2.success) {
      Logger.log('Failed to create sample accounts');
      return;
    }

    const now = new Date();
    const tz = Session.getScriptTimeZone();

    // Add sample transactions for the current month
    const sampleTransactions = [
      { accountId: acc1.accountId, date: new Date(now.getFullYear(), now.getMonth(), 1), type: 'Income', category: 'Salary', amount: 75000, description: 'Monthly salary' },
      { accountId: acc1.accountId, date: new Date(now.getFullYear(), now.getMonth(), 3), type: 'Expense', category: 'Rent', amount: 15000, description: 'Monthly rent' },
      { accountId: acc1.accountId, date: new Date(now.getFullYear(), now.getMonth(), 5), type: 'Expense', category: 'Groceries', amount: 4500, description: 'Weekly groceries' },
      { accountId: acc1.accountId, date: new Date(now.getFullYear(), now.getMonth(), 7), type: 'Expense', category: 'Bills & Utilities', amount: 3200, description: 'Electricity + Internet' },
      { accountId: acc1.accountId, date: new Date(now.getFullYear(), now.getMonth(), 10), type: 'Expense', category: 'Fuel', amount: 2800, description: 'Petrol' },
      { accountId: acc2.accountId, date: new Date(now.getFullYear(), now.getMonth(), 2), type: 'Income', category: 'Freelance', amount: 15000, description: 'Freelance project' },
      { accountId: acc2.accountId, date: new Date(now.getFullYear(), now.getMonth(), 8), type: 'Expense', category: 'Food & Dining', amount: 2500, description: 'Restaurant dinners' },
      { accountId: acc3.accountId, date: new Date(now.getFullYear(), now.getMonth(), 6), type: 'Expense', category: 'Shopping', amount: 5500, description: 'Amazon order' },
      { accountId: acc3.accountId, date: new Date(now.getFullYear(), now.getMonth(), 9), type: 'Expense', category: 'Subscriptions', amount: 1200, description: 'Netflix + Spotify' },
      { accountId: acc4.accountId, date: new Date(now.getFullYear(), now.getMonth(), 4), type: 'Expense', category: 'Food & Dining', amount: 350, description: 'Swiggy order' }
    ];

    // Add previous month transactions
    const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthTransactions = [
      { accountId: acc1.accountId, date: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 1), type: 'Income', category: 'Salary', amount: 75000, description: 'Monthly salary' },
      { accountId: acc1.accountId, date: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 5), type: 'Expense', category: 'Rent', amount: 15000, description: 'Monthly rent' },
      { accountId: acc1.accountId, date: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 10), type: 'Expense', category: 'Groceries', amount: 3800, description: 'Groceries' },
      { accountId: acc1.accountId, date: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 15), type: 'Expense', category: 'Transport', amount: 1500, description: 'Uber rides' },
      { accountId: acc2.accountId, date: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), 12), type: 'Expense', category: 'Entertainment', amount: 1800, description: 'Movie + concert' }
    ];

    sampleTransactions.concat(prevMonthTransactions).forEach(function (tx) {
      addTransaction(tx);
    });

    // Add sample budgets
    const budgetMonth = Utilities.formatDate(now, tz, 'yyyy-MM');
    setBudget({ category: 'Groceries', monthlyLimit: 6000, month: budgetMonth });
    setBudget({ category: 'Food & Dining', monthlyLimit: 5000, month: budgetMonth });
    setBudget({ category: 'Shopping', monthlyLimit: 8000, month: budgetMonth });
    setBudget({ category: 'Entertainment', monthlyLimit: 3000, month: budgetMonth });
    setBudget({ category: 'Fuel', monthlyLimit: 4000, month: budgetMonth });

    // Add sample savings goal
    addSavingsGoal({
      name: 'Emergency Fund',
      targetAmount: 300000,
      currentAmount: 75000,
      linkedAccountId: acc1.accountId,
      deadline: new Date(now.getFullYear() + 1, 11, 31),
      priority: 'High',
      icon: '🛡️'
    });

    addSavingsGoal({
      name: 'Vacation Fund',
      targetAmount: 100000,
      currentAmount: 15000,
      linkedAccountId: acc2.accountId,
      deadline: new Date(now.getFullYear() + 1, 5, 30),
      priority: 'Medium',
      icon: '✈️'
    });

    // Add sample loan
    addLoan({
      name: 'Car Loan',
      linkedAccountId: '',
      principal: 500000,
      interestRate: 8.5,
      tenure: 60,
      startDate: new Date(now.getFullYear() - 1, 0, 1)
    });

    // Add sample recurring transaction
    addRecurringTransaction({
      accountId: acc1.accountId,
      amount: 15000,
      type: 'Expense',
      category: 'Rent',
      description: 'Monthly rent payment',
      frequency: 'Monthly',
      nextDueDate: new Date(now.getFullYear(), now.getMonth() + 1, 1),
      autoPost: false
    });

    addRecurringTransaction({
      accountId: acc1.accountId,
      amount: 1200,
      type: 'Expense',
      category: 'Subscriptions',
      description: 'Netflix + Spotify',
      frequency: 'Monthly',
      nextDueDate: new Date(now.getFullYear(), now.getMonth(), 25),
      autoPost: true
    });

    // Add sample advances
    addAdvance({
      personName: 'Ramesh Singh',
      type: 'Lent',
      initialAmount: 15000,
      startDate: new Date(now.getFullYear(), now.getMonth(), 10),
      dueDate: new Date(now.getFullYear(), now.getMonth() + 2, 10),
      linkedAccountId: acc1.accountId,
      notes: 'For medical emergency'
    });

    addAdvance({
      personName: 'Suresh Kumar',
      type: 'Borrowed',
      initialAmount: 5000,
      startDate: new Date(now.getFullYear(), now.getMonth(), 5),
      dueDate: new Date(now.getFullYear(), now.getMonth() + 1, 5),
      linkedAccountId: acc2.accountId,
      notes: 'Cash needed for trip'
    });

    // Add sample investments
    addInvestment({ Name: 'HDFC Midcap', InvestmentType: 'Mutual Fund', InvestedAmount: 50000, CurrentValue: 55000 });
    addInvestment({ Name: 'Reliance', InvestmentType: 'Stocks', InvestedAmount: 10000, CurrentValue: 9000 });
    addInvestment({ Name: 'SBI FD', InvestmentType: 'Fixed Deposit', InvestedAmount: 100000, CurrentValue: 105000 });

    // Take a net worth snapshot
    takeNetWorthSnapshot();

    invalidateAllCaches();
    SpreadsheetApp.getUi().alert('✅ Sample data added successfully!\n\n• 4 Accounts\n• 15 Transactions\n• 5 Budgets\n• 2 Savings Goals\n• 1 Loan\n• 2 Advances\n• 3 Investments\n• 2 Recurring Transactions');
  } catch (e) {
    Logger.log('Error in addSampleData: ' + e.message);
    SpreadsheetApp.getUi().alert('❌ Error adding sample data: ' + e.message);
  }
}

/**
 * Clears all data rows from Accounts, Transactions, and MonthlyBalances sheets.
 * Preserves headers.
 */
function clearAllDataServer() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetsToClear = [
      SHEET_NAMES.ACCOUNTS,
      SHEET_NAMES.TRANSACTIONS,
      SHEET_NAMES.MONTHLY_BALANCES
    ];

    sheetsToClear.forEach(function (name) {
      const sheet = ss.getSheetByName(name);
      if (sheet && sheet.getLastRow() > 1) {
        sheet.deleteRows(2, sheet.getLastRow() - 1);
      }
    });

    invalidateAllCaches();

    try {
      SpreadsheetApp.getUi().alert('✅ All data cleared from Accounts, Transactions, and MonthlyBalances.');
    } catch (uiErr) {
      // Called from web app, no UI available
      Logger.log('Data cleared successfully (no UI available).');
    }
  } catch (e) {
    Logger.log('Error in clearAllDataServer: ' + e.message);
    try {
      SpreadsheetApp.getUi().alert('❌ Error clearing data: ' + e.message);
    } catch (uiErr) {
      // Ignore UI errors when called from web
    }
  }
}

/**
 * Exports all transactions as a CSV string.
 * @returns {string} CSV content with headers.
 */
function exportTransactionsCSV() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 1) return 'No transactions found.';

    const data = sheet.getRange(1, 1, sheet.getLastRow(), 11).getValues();
    const tz = Session.getScriptTimeZone();

    const csvLines = data.map(function (row, index) {
      return row.map(function (cell, colIndex) {
        // Format dates for CSV
        if (index > 0 && colIndex === 2 && cell instanceof Date) {
          return Utilities.formatDate(cell, tz, 'yyyy-MM-dd');
        }
        // Escape commas and quotes
        const str = safeToString(cell);
        if (str.indexOf(',') >= 0 || str.indexOf('"') >= 0 || str.indexOf('\n') >= 0) {
          return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
      }).join(',');
    });

    return csvLines.join('\n');
  } catch (e) {
    Logger.log('Error in exportTransactionsCSV: ' + e.message);
    return 'Error exporting transactions: ' + e.message;
  }
}


// ========================================================================
//  HELPER / UTILITY FUNCTIONS
// ========================================================================

/**
 * Parses various date input formats into a Date object (date-only, no time).
 * @param {*} dateInput - Date string, Date object, or number.
 * @returns {Date|null} A Date object set to midnight, or null if invalid.
 */
function parseDateOnly(dateInput) {
  try {
    if (!dateInput) return null;

    if (dateInput instanceof Date) {
      if (isNaN(dateInput.getTime())) return null;
      return new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
    }

    if (typeof dateInput === 'number') {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return null;
      return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    if (typeof dateInput === 'string') {
      const str = dateInput.trim();
      if (!str) return null;

      // Try ISO format (yyyy-MM-dd or yyyy-MM-ddTHH:mm:ss)
      const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (isoMatch) {
        const d = new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10));
        if (!isNaN(d.getTime())) return d;
      }

      // Try dd/MM/yyyy or MM/dd/yyyy
      const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (slashMatch) {
        let day = parseInt(slashMatch[1], 10);
        let month = parseInt(slashMatch[2], 10);
        const year = parseInt(slashMatch[3], 10);
        // Smart swap if month is invalid (>12) and day is valid month (<=12)
        if (month > 12 && day <= 12) {
          const temp = day;
          day = month;
          month = temp;
        }
        const d = new Date(year, month - 1, day);
        if (!isNaN(d.getTime())) return d;
      }

      // Try dd-MM-yyyy or MM-dd-yyyy
      const dashMatch = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
      if (dashMatch) {
        let day = parseInt(dashMatch[1], 10);
        let month = parseInt(dashMatch[2], 10);
        const year = parseInt(dashMatch[3], 10);
        // Smart swap if month is invalid (>12) and day is valid month (<=12)
        if (month > 12 && day <= 12) {
          const temp = day;
          day = month;
          month = temp;
        }
        const d = new Date(year, month - 1, day);
        if (!isNaN(d.getTime())) return d;
      }

      // Try yyyy-MM (e.g. 2026-06)
      const yyyyMmMatch = str.match(/^(\d{4})-(\d{2})$/);
      if (yyyyMmMatch) {
        const d = new Date(parseInt(yyyyMmMatch[1], 10), parseInt(yyyyMmMatch[2], 10) - 1, 1);
        if (!isNaN(d.getTime())) return d;
      }

      // Try MM/yyyy (e.g. 06/2026)
      const mmYyyyMatch = str.match(/^(\d{1,2})\/(\d{4})$/);
      if (mmYyyyMatch) {
        const d = new Date(parseInt(mmYyyyMatch[2], 10), parseInt(mmYyyyMatch[1], 10) - 1, 1);
        if (!isNaN(d.getTime())) return d;
      }

      // Try MMM-yy or MMM-yyyy (e.g. Jun-26, Jun-2026)
      const mmmYyMatch = str.match(/^([A-Za-z]{3})[-/']?(\d{2,4})$/);
      if (mmmYyMatch) {
        const monthsMap = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
        const monthName = mmmYyMatch[1].toLowerCase();
        if (monthsMap[monthName] !== undefined) {
          const month = monthsMap[monthName];
          let year = parseInt(mmmYyMatch[2], 10);
          if (year < 100) year += 2000;
          const d = new Date(year, month, 1);
          if (!isNaN(d.getTime())) return d;
        }
      }

      // Fallback to native parse
      const fallback = new Date(str);
      if (!isNaN(fallback.getTime())) {
        return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
      }
    }

    return null;
  } catch (e) {
    Logger.log('Error in parseDateOnly: ' + e.message);
    return null;
  }
}

/**
 * Formats a given Date object to IST in 'dd/MM/yyyy HH:mm:ss' format.
 * @param {Date} [dateObj] - The Date object to format. Defaults to current date/time.
 * @returns {string} Formatted date string.
 */
function formatDateTimeIST(dateObj) {
  if (!dateObj) dateObj = new Date();
  return Utilities.formatDate(dateObj, "Asia/Kolkata", "dd-MM-yyyy HH:mm:ss");
}

function parseTimestamp(timestampInput) {
  if (!timestampInput) return new Date(0);
  if (timestampInput instanceof Date) return timestampInput;
  if (typeof timestampInput === 'string') {
    const str = timestampInput.trim();
    const dashMatch = str.match(/^(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})/);
    if (dashMatch) {
      return new Date(dashMatch[3], dashMatch[2] - 1, dashMatch[1], dashMatch[4], dashMatch[5], dashMatch[6]);
    }
    const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})/);
    if (slashMatch) {
      return new Date(slashMatch[3], slashMatch[2] - 1, slashMatch[1], slashMatch[4], slashMatch[5], slashMatch[6]);
    }
  }
  return new Date(timestampInput);
}


/**
 * Parses a date input and returns an ISO date string or formatted date string.
 * @param {*} dateInput - Date string, Date object, or number.
 * @returns {string} Formatted date string, or empty string if invalid.
 */
function parseAndSerializeDateOnly(dateInput) {
  try {
    const d = parseDateOnly(dateInput);
    if (!d) return '';
    return Utilities.formatDate(d, "Asia/Kolkata", "dd-MM-yyyy");
  } catch (e) {
    Logger.log('Error in parseAndSerializeDateOnly: ' + e.message);
    return '';
  }
}

/**
 * Creates a Date object suitable for writing to a sheet (date-only, midnight).
 * @param {*} dateInput - Date string, Date object, or number.
 * @returns {Date} A Date object set to midnight in the script timezone.
 */
function createDateOnlyForSheet(dateInput) {
  try {
    const d = parseDateOnly(dateInput);
    if (!d) return new Date();
    // Return as-is (midnight date) for sheet storage
    return d;
  } catch (e) {
    Logger.log('Error in createDateOnlyForSheet: ' + e.message);
    return new Date();
  }
}

/**
 * Safely converts a value to a number.
 * @param {*} value - The value to convert.
 * @returns {number} The numeric value, or 0 if conversion fails.
 */
function safeToNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  const num = Number(value);
  return isNaN(num) ? 0 : num;
}

/**
 * Safely converts a value to a string.
 * @param {*} value - The value to convert.
 * @returns {string} The string value, or empty string if null/undefined.
 */
function safeToString(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

/**
 * Generates a sequential unique ID with a given prefix (e.g. ACC-0001)
 * @param {string} prefix - The prefix for the ID (e.g., 'INC', 'ACC').
 * @returns {string} A unique identifier string.
 */
function getNextSequentialId(prefix) {
  const lock = LockService.getDocumentLock();
  try {
    lock.waitLock(10000); // wait up to 10 seconds for concurrent requests
    const props = PropertiesService.getDocumentProperties();
    const key = prefix + '_LAST_ID';
    let lastIdStr = props.getProperty(key);
    let nextIdNum = 1;
    if (lastIdStr) {
      nextIdNum = parseInt(lastIdStr, 10) + 1;
    }
    props.setProperty(key, nextIdNum.toString());
    return prefix + '-' + nextIdNum.toString().padStart(4, '0');
  } catch (e) {
    Logger.log('Error generating ID for ' + prefix + ': ' + e.message);
    // Fallback if lock fails
    return prefix + '-' + new Date().getTime();
  } finally {
    try {
      if (lock && typeof lock.hasLock === 'function' && lock.hasLock()) {
        lock.releaseLock();
      }
    } catch (lockErr) {
      Logger.log('Error releasing lock for ' + prefix + ': ' + lockErr.message);
    }
  }
}

/**
 * Migrates all existing IDs in the spreadsheet to the new sequential format.
 * This is a one-time utility function.
 */
function migrateToSequentialIds() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.alert('Confirm Migration', 'Are you sure you want to migrate all existing IDs to the new sequential format? This cannot be undone.', ui.ButtonSet.YES_NO);
  if (response !== ui.Button.YES) return;

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const props = PropertiesService.getDocumentProperties();
    // Clear existing counters to restart from 1 based on current rows
    const keys = props.getKeys();
    keys.forEach(k => {
      if (k.endsWith('_LAST_ID')) props.deleteProperty(k);
    });

    // Helper to generate next ID bypassing lock for batch processing
    const counters = {};
    function nextId(prefix) {
      counters[prefix] = (counters[prefix] || 0) + 1;
      return prefix + '-' + counters[prefix].toString().padStart(4, '0');
    }

    const mappings = {}; // oldId -> newId

    // 1. Account Types
    const typeSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNT_TYPES);
    if (typeSheet && typeSheet.getLastRow() > 1) {
      const data = typeSheet.getRange(2, 1, typeSheet.getLastRow() - 1, 1).getValues();
      const newData = [];
      data.forEach(r => {
        const oldId = r[0].toString();
        const newId = nextId('ACT');
        mappings[oldId] = newId;
        newData.push([newId]);
      });
      typeSheet.getRange(2, 1, newData.length, 1).setValues(newData);
    }

    // 2. Categories
    const catSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
    if (catSheet && catSheet.getLastRow() > 1) {
      const data = catSheet.getRange(2, 1, catSheet.getLastRow() - 1, 1).getValues();
      const newData = [];
      data.forEach(r => {
        const oldId = r[0].toString();
        const newId = nextId('CAT');
        mappings[oldId] = newId;
        newData.push([newId]);
      });
      catSheet.getRange(2, 1, newData.length, 1).setValues(newData);
    }

    // 3. Accounts
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
    if (accSheet && accSheet.getLastRow() > 1) {
      const data = accSheet.getRange(2, 1, accSheet.getLastRow() - 1, 1).getValues();
      const newData = [];
      data.forEach(r => {
        const oldId = r[0].toString();
        if (oldId) {
          const newId = nextId('ACC');
          mappings[oldId] = newId;
          newData.push([newId]);
        } else {
          newData.push(['']);
        }
      });
      accSheet.getRange(2, 1, newData.length, 1).setValues(newData);
    }

    // 4. Update Foreign Keys & Migrate other sheets
    const sheetsToMigrate = [
      { name: SHEET_NAMES.TRANSACTIONS, prefixGen: r => r[3] === 'Income' ? 'INC' : (r[3] === 'Expense' ? 'EXP' : 'TRF'), fks: [[1, mappings], [8, mappings]] },
      { name: SHEET_NAMES.BUDGETS, prefixGen: () => 'BGT', fks: [] },
      { name: SHEET_NAMES.SAVINGS_GOALS, prefixGen: () => 'GOL', fks: [[4, mappings]] },
      { name: SHEET_NAMES.LOANS, prefixGen: () => 'LON', fks: [[2, mappings]] },
      { name: SHEET_NAMES.ADVANCES, prefixGen: () => 'ADV', fks: [[7, mappings]] },
      { name: SHEET_NAMES.RECURRING_TRANSACTIONS, prefixGen: () => 'REC', fks: [[1, mappings]] }
    ];

    sheetsToMigrate.forEach(config => {
      const sheet = ss.getSheetByName(config.name);
      if (sheet && sheet.getLastRow() > 1) {
        const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn());
        const data = range.getValues();
        let changed = false;

        data.forEach(row => {
          // Update Primary Key
          const oldId = row[0] ? row[0].toString() : '';
          if (oldId) {
            const newId = nextId(config.prefixGen(row));
            mappings[oldId] = newId;
            row[0] = newId;
            changed = true;
          }
          // Update Foreign Keys
          config.fks.forEach(fk => {
            const colIdx = fk[0];
            const map = fk[1];
            const oldFk = row[colIdx] ? row[colIdx].toString() : '';
            if (oldFk && map[oldFk]) {
              row[colIdx] = map[oldFk];
              changed = true;
            }
          });
        });

        if (changed) {
          range.setValues(data);
        }
      }
    });

    // Save final counter values to PropertiesService
    Object.keys(counters).forEach(prefix => {
      props.setProperty(prefix + '_LAST_ID', counters[prefix].toString());
    });

    invalidateAllCaches();
    ui.alert('Migration Complete', 'Successfully migrated all records to sequential IDs.', ui.ButtonSet.OK);

  } catch (e) {
    Logger.log('Migration error: ' + e.message);
    ui.alert('Migration Error', e.message, ui.ButtonSet.OK);
  }
}

/**
 * Finds the row index in a 2D data array where column matches the target value.
 * @param {Array[]} data - 2D array of sheet data (without headers).
 * @param {string} targetValue - The value to search for.
 * @param {number} columnIndex - The column index to search in (0-indexed).
 * @returns {number} Row index (0-indexed within data), or -1 if not found.
 * @private
 */
function _findRowIndex(data, targetValue, columnIndex) {
  for (let i = 0; i < data.length; i++) {
    if (safeToString(data[i][columnIndex]) === targetValue) {
      return i;
    }
  }
  return -1;
}

/**
 * Gets an account name by its ID from account data.
 * @param {string} accountId - The account ID.
 * @param {Object[]} [accountData] - Optional pre-fetched account data.
 * @returns {string} The account name, or 'Unknown' if not found.
 */
function getAccountNameById(accountId, accountData) {
  try {
    if (!accountId) return 'Unknown';

    if (!accountData) {
      accountData = getAccounts();
    }

    for (let i = 0; i < accountData.length; i++) {
      if (accountData[i].id === accountId) {
        return accountData[i].name;
      }
    }
    return 'Unknown';
  } catch (e) {
    Logger.log('Error in getAccountNameById: ' + e.message);
    return 'Unknown';
  }
}

// ========================================================================
//  AUTHENTICATION & OTP SYSTEM
// ========================================================================

function getGlobalPepper() {
  const props = PropertiesService.getScriptProperties();
  let pepper = props.getProperty('GLOBAL_PEPPER');
  if (!pepper) {
    pepper = Utilities.getUuid();
    props.setProperty('GLOBAL_PEPPER', pepper);
  }
  return pepper;
}

function hashPassword(password) {
  const pepper = getGlobalPepper();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password + pepper);
  let hash = '';
  for (let i = 0; i < digest.length; i++) {
    let byte = digest[i];
    if (byte < 0) byte += 256;
    let hexStr = byte.toString(16);
    if (hexStr.length == 1) hexStr = '0' + hexStr;
    hash += hexStr;
  }
  return hash;
}

function hashPasswordLegacy(password) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password);
  let hash = '';
  for (let i = 0; i < digest.length; i++) {
    let byte = digest[i];
    if (byte < 0) byte += 256;
    let hexStr = byte.toString(16);
    if (hexStr.length == 1) hexStr = '0' + hexStr;
    hash += hexStr;
  }
  return hash;
}

function _generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function _sendOTP(email, otp, purpose) {
  const subject = `SmartDash ${purpose} OTP`;
  const body = `Your 6-digit OTP for ${purpose} is: ${otp}\n\nThis OTP is valid for 10 minutes.\n\nSmartDash Finance Tracker`;
  try {
    MailApp.sendEmail(email, subject, body);
    return true;
  } catch(e) {
    Logger.log('Error sending email: ' + e.message);
    return false;
  }
}

function initiateRegistration(email) {
  try {
    if (!email) return { success: false, message: 'Email is required' };
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    if (!usersSheet) {
      setupAllSheets();
      usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    }
    
    const normEmail = String(email || '').trim().toLowerCase();
    const usersData = usersSheet.getDataRange().getValues();
    for (let i = 1; i < usersData.length; i++) {
      if (String(usersData[i][0] || '').trim().toLowerCase() === normEmail) {
        return { success: false, message: 'Email is already registered' };
      }
    }
    
    const otp = _generateOTP();
    const expiresAt = new Date(new Date().getTime() + 10 * 60000);
    
    const otpSheet = ss.getSheetByName(SHEET_NAMES.OTPS);
    otpSheet.appendRow([normEmail, otp, 'Registration', formatDateTimeIST(expiresAt)]);
    
    const emailSent = _sendOTP(normEmail, otp, 'Registration');
    if (!emailSent) return { success: false, message: 'Failed to send OTP email. Please ensure script has permission.' };
    
    return { success: true, message: 'OTP sent to ' + normEmail };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

function verifyRegistration(email, otp, password) {
  try {
    const normEmail = String(email || '').trim().toLowerCase();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const otpSheet = ss.getSheetByName(SHEET_NAMES.OTPS);
    const otpData = otpSheet.getDataRange().getValues();
    
    let validOtpIndex = -1;
    for (let i = otpData.length - 1; i >= 1; i--) {
      if (String(otpData[i][0] || '').trim().toLowerCase() === normEmail && otpData[i][2] === 'Registration') {
        const expiresAt = parseTimestamp(otpData[i][3]);
        if (new Date() <= expiresAt && otpData[i][1].toString() === otp.toString()) {
          validOtpIndex = i;
          break;
        }
      }
    }
    
    if (validOtpIndex === -1) {
      return { success: false, message: 'Invalid or expired OTP' };
    }
    
    otpSheet.deleteRow(validOtpIndex + 1);
    
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const pwdHash = hashPassword(password);
    usersSheet.appendRow([normEmail, pwdHash, formatDateTimeIST()]);
    
    return { success: true, message: 'Registration successful' };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

function _issueSessionToken(email) {
  const token = Utilities.getUuid();
  try {
    CacheService.getScriptCache().put('sess_' + token, email, 21600);
    PropertiesService.getScriptProperties().setProperty('SESS_' + token, JSON.stringify({ email: email, ts: Date.now() }));
  } catch (e) {}
  return token;
}

function _getSessionEmail(token) {
  if (!token) return '';
  try {
    const cached = CacheService.getScriptCache().get('sess_' + token);
    if (cached) return cached;
    const raw = PropertiesService.getScriptProperties().getProperty('SESS_' + token);
    if (raw) {
      const obj = JSON.parse(raw);
      // Valid for 7 days
      if (obj && obj.ts && (Date.now() - obj.ts) < 7 * 24 * 60 * 60 * 1000) {
        const email = obj.email || 'user';
        CacheService.getScriptCache().put('sess_' + token, email, 21600);
        return email;
      }
      PropertiesService.getScriptProperties().deleteProperty('SESS_' + token);
    }
  } catch (e) {}
  return '';
}

function _isValidSessionToken(token) {
  return Boolean(_getSessionEmail(token));
}

function loginUser(email, password) {
  try {
    const normEmail = String(email || '').trim().toLowerCase();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    if (!usersSheet) return { success: false, message: 'System not setup' };
    
    const usersData = usersSheet.getDataRange().getValues();
    const secureHash = hashPassword(password);
    const legacyHash = hashPasswordLegacy(password);
    
    for (let i = 1; i < usersData.length; i++) {
      if (String(usersData[i][0] || '').trim().toLowerCase() === normEmail) {
        if (usersData[i][1] === secureHash) {
          return { success: true, token: _issueSessionToken(normEmail) };
        } else if (usersData[i][1] === legacyHash) {
          // Seamlessly upgrade legacy hash to secure hash
          usersSheet.getRange(i + 1, 2).setValue(secureHash);
          return { success: true, token: _issueSessionToken(normEmail) };
        }
      }
    }
    return { success: false, message: 'Invalid credentials' };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

/**
 * Single-round-trip login + initial dashboard data fetch for fast web/Android startup.
 */
function loginAndGetInitialData(email, password, startDateStr, endDateStr, groupBy) {
  const auth = loginUser(email, password);
  if (!auth || !auth.success) {
    return auth || { success: false, message: 'Invalid credentials' };
  }
  const initialData = getInitialAppData(startDateStr, endDateStr, groupBy || 'custom', false);
  return {
    success: true,
    token: auth.token,
    initialData: initialData
  };
}

function initiatePasswordReset(email) {
  try {
    const normEmail = String(email || '').trim().toLowerCase();
    if (!normEmail) return { success: false, message: 'Email is required' };
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const usersData = usersSheet.getDataRange().getValues();
    
    let userExists = false;
    for (let i = 1; i < usersData.length; i++) {
      if (String(usersData[i][0] || '').trim().toLowerCase() === normEmail) {
        userExists = true;
        break;
      }
    }
    
    if (!userExists) return { success: false, message: 'Email not found' };
    
    const otp = _generateOTP();
    const expiresAt = new Date(new Date().getTime() + 10 * 60000);
    const otpSheet = ss.getSheetByName(SHEET_NAMES.OTPS);
    otpSheet.appendRow([normEmail, otp, 'Password Reset', formatDateTimeIST(expiresAt)]);
    
    const emailSent = _sendOTP(normEmail, otp, 'Password Reset');
    if (!emailSent) return { success: false, message: 'Failed to send OTP email' };
    
    return { success: true, message: 'OTP sent to ' + normEmail };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

function verifyPasswordReset(email, otp, newPassword) {
  try {
    const normEmail = String(email || '').trim().toLowerCase();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const otpSheet = ss.getSheetByName(SHEET_NAMES.OTPS);
    const otpData = otpSheet.getDataRange().getValues();
    
    let validOtpIndex = -1;
    for (let i = otpData.length - 1; i >= 1; i--) {
      if (String(otpData[i][0] || '').trim().toLowerCase() === normEmail && otpData[i][2] === 'Password Reset') {
        const expiresAt = parseTimestamp(otpData[i][3]);
        if (new Date() <= expiresAt && otpData[i][1].toString() === otp.toString()) {
          validOtpIndex = i;
          break;
        }
      }
    }
    
    if (validOtpIndex === -1) {
      return { success: false, message: 'Invalid or expired OTP' };
    }
    
    otpSheet.deleteRow(validOtpIndex + 1);
    
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const usersData = usersSheet.getDataRange().getValues();
    const hashed = hashPassword(newPassword);
    
    for (let i = 1; i < usersData.length; i++) {
      if (String(usersData[i][0] || '').trim().toLowerCase() === normEmail) {
        usersSheet.getRange(i + 1, 2).setValue(hashed);
        return { success: true, message: 'Password reset successful' };
      }
    }
    
    return { success: false, message: 'User not found during reset' };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

// ========================================================================
//  AUTOMATION / TRIGGERS
// ========================================================================

/**
 * Installs a time-driven trigger to process recurring transactions daily.
 */
function installDailyTrigger() {
  try {
    // Check if trigger already exists
    const triggers = ScriptApp.getProjectTriggers();
    let exists = false;
    for (let i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'processRecurringTransactions') {
        exists = true;
        break;
      }
    }
    
    if (!exists) {
      ScriptApp.newTrigger('processRecurringTransactions')
        .timeBased()
        .atHour(1)
        .everyDays(1)
        .create();
      SpreadsheetApp.getUi().alert('✅ Daily automation trigger installed successfully! Recurring transactions will now post automatically between 1 AM and 2 AM.');
    } else {
      SpreadsheetApp.getUi().alert('The daily trigger is already installed.');
    }
  } catch (e) {
    SpreadsheetApp.getUi().alert('❌ Error installing trigger: ' + e.message);
  }
}

/**
 * Retrieves all recurring transactions.
 * @returns {Object[]} Array of recurring transactions.
 */
function getRecurringTransactions() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.RECURRING_TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 13).getValues();
    return data
      .filter(function (row) { return row[0] !== '' && row[0] !== null; })
      .map(function (row) {
        return {
          id: safeToString(row[0]),
          accountId: safeToString(row[1]),
          amount: safeToNumber(row[2]),
          type: safeToString(row[3]),
          category: safeToString(row[4]),
          description: safeToString(row[5]),
          frequency: safeToString(row[6]),
          nextDueDate: parseAndSerializeDateOnly(row[7]),
          autoPost: row[8] === true || row[8] === 'TRUE' || row[8] === 'true',
          status: safeToString(row[9]),
          createdAt: safeToString(row[10]),
          linkedInvestmentId: safeToString(row[11] || ''),
          toAccountId: safeToString(row[12] || '')
        };
      });
  } catch (e) {
    Logger.log('Error in getRecurringTransactions: ' + e.message);
    return [];
  }
}

/**
 * Processes recurring transactions that are due.
 * Run automatically by a time-driven trigger.
 */
function processRecurringTransactions() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.RECURRING_TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return;
    
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 13).getValues();
    const now = new Date();
    now.setHours(0, 0, 0, 0); // Start of today
    
    let processedCount = 0;
    
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (row[0] === '' || row[0] === null) continue;
      
      const status = safeToString(row[9]);
      const autoPost = row[8] === true || row[8] === 'TRUE' || row[8] === 'true';
      
      if (status !== 'Active' || !autoPost) continue;
      
      const nextDueDate = parseDateOnly(row[7]);
      if (!nextDueDate) continue;
      
      if (nextDueDate <= now) {
        // Due for posting
        const accountId = safeToString(row[1]);
        const amount = safeToNumber(row[2]);
        const type = safeToString(row[3]);
        const category = safeToString(row[4]);
        const description = safeToString(row[5]);
        const frequency = safeToString(row[6]);
        const linkedInvestmentId = safeToString(row[11] || '');
        const toAccountId = safeToString(row[12] || '');
        
        // Add transaction
        const txnPayload = {
          accountId: accountId,
          date: nextDueDate, // Use the due date as tx date
          type: type,
          category: category,
          amount: amount,
          description: description + ' (Auto-posted)',
          linkedInvestmentId: linkedInvestmentId
        };
        
        if (type === 'Transfer') {
          txnPayload.transferType = 'account';
          txnPayload.toAccountId = toAccountId;
        }

        addTransaction(txnPayload);
        
        // Calculate next due date
        const newDueDate = new Date(nextDueDate);
        if (frequency === 'Daily') newDueDate.setDate(newDueDate.getDate() + 1);
        else if (frequency === 'Weekly') newDueDate.setDate(newDueDate.getDate() + 7);
        else if (frequency === 'Monthly') newDueDate.setMonth(newDueDate.getMonth() + 1);
        else if (frequency === 'Yearly') newDueDate.setFullYear(newDueDate.getFullYear() + 1);
        else newDueDate.setMonth(newDueDate.getMonth() + 1); // Default to monthly
        
        // Update sheet
        sheet.getRange(i + 2, 8).setValue(createDateOnlyForSheet(newDueDate));
        processedCount++;
      }
    }
    
    if (processedCount > 0) {
      invalidateAllCaches();
      Logger.log('Processed ' + processedCount + ' auto-post recurring transactions.');
    }
  } catch (e) {
    Logger.log('Error in processRecurringTransactions: ' + e.message);
  }
}
// ========================================================================
//  ADVANCES (Lend & Borrow) CRUD
// ========================================================================

/**
 * Retrieves all advances.
 * @returns {Object[]} Array of advances.
 */
function getAdvances() {
  try {
    return getCachedData('advances', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ADVANCES);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          return {
            id: safeToString(row[0]),
            personName: safeToString(row[1]),
            type: safeToString(row[2]),
            initialAmount: safeToNumber(row[3]),
            outstandingBalance: safeToNumber(row[4]),
            startDate: parseAndSerializeDateOnly(row[5]),
            dueDate: parseAndSerializeDateOnly(row[6]),
            linkedAccountId: safeToString(row[7]),
            status: safeToString(row[8]),
            notes: safeToString(row[9])
          };
        });
    }, 120);
  } catch (e) {
    Logger.log('Error in getAdvances: ' + e.message);
    return [];
  }
}

/**
 * Ensures a Cash account exists and returns its ID.
 * @returns {string} Account ID for Cash
 */
function getOrCreateCashAccount() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
  if (!sheet) return null;
  
  const rows = sheet.getLastRow() >= 2 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues() : [];
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][1].toLowerCase() === 'cash' || rows[i][2].toLowerCase() === 'cash') {
      return rows[i][0];
    }
  }
  
  // If not found, ensure 'Cash' exists in AccountTypes
  const typeSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNT_TYPES);
  let cashTypeExists = false;
  if (typeSheet && typeSheet.getLastRow() >= 2) {
    const types = typeSheet.getRange(2, 2, typeSheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < types.length; i++) {
      if (types[i][0] === 'Cash') {
        cashTypeExists = true;
        break;
      }
    }
  }
  if (!cashTypeExists && typeSheet) {
    const newTypeId = typeSheet.getLastRow();
    typeSheet.appendRow([newTypeId, 'Cash']);
  }
  
  // Create account
  const newAccountId = getNextSequentialId('ACC');
  const now = new Date();
  const dateOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  sheet.appendRow([
    newAccountId,
    'Cash', // AccountName
    'Cash', // AccountType
    0,      // OpeningBalance
    0,      // CurrentBalance
    'INR',  // Currency
    createDateOnlyForSheet(dateOnly) // CreatedDate
  ]);
  
  return newAccountId;
}

/**
 * Adds a new advance.
 * @param {Object} data 
 * @returns {Object} {success, id, error}
 */
// Existing addAdvance retained
// Deprecated editAdvance function removed to avoid duplication.
function addAdvance(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ADVANCES);
    if (!sheet) return { success: false, error: 'Advances sheet not found' };

    const advanceId = getNextSequentialId('ADV');
    const initialAmount = parseFloat(data.initialAmount);
    
    let accountId = data.linkedAccountId;
    if (accountId === 'CASH') {
      accountId = getOrCreateCashAccount();
      data.linkedAccountId = accountId;
    }
    
    // Create the transaction to track cash movement
    const txData = {
      accountId: accountId,
      date: data.startDate,
      type: data.type === 'Lent' ? 'Expense' : 'Income',
      category: data.type === 'Lent' ? 'Advance Lent' : 'Advance Borrowed',
      amount: initialAmount,
      description: (data.type === 'Lent' ? 'Lent to ' : 'Borrowed from ') + data.personName
    };
    
    const txResult = addTransaction(txData);
    if (!txResult.success) {
      return { success: false, error: 'Failed to record cash movement: ' + txResult.error };
    }

    sheet.appendRow([
      advanceId,
      data.personName,
      data.type,
      initialAmount,
      initialAmount, // outstanding balance
      parseDateOnly(data.startDate) ? createDateOnlyForSheet(parseDateOnly(data.startDate)) : '',
      parseDateOnly(data.dueDate) ? createDateOnlyForSheet(parseDateOnly(data.dueDate)) : '',
      data.linkedAccountId,
      'Active',
      data.notes || ''
    ]);

    invalidateAllCaches();
    return { success: true, id: advanceId };
  } catch (e) {
    Logger.log('Error in addAdvance: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Repays a portion or full amount of an advance.
 * @param {Object} data - { id, amount, date, accountId }
 * @returns {Object}
 */
function repayAdvance(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ADVANCES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, error: 'Advances sheet empty' };

    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    let rowIndex = -1;
    let advance = null;

    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === data.id) {
        rowIndex = i + 2;
        advance = {
          personName: rows[i][1],
          type: rows[i][2],
          outstanding: safeToNumber(rows[i][4])
        };
        break;
      }
    }

    if (rowIndex === -1) return { success: false, error: 'Advance not found' };

    const repayAmount = parseFloat(data.amount);
    if (repayAmount <= 0) return { success: false, error: 'Amount must be greater than 0' };
    
    let newOutstanding = advance.outstanding - repayAmount;
    if (newOutstanding < 0) newOutstanding = 0;
    const newStatus = newOutstanding === 0 ? 'Settled' : 'Active';

    let accountId = data.accountId;
    if (accountId === 'CASH') {
      accountId = getOrCreateCashAccount();
      data.accountId = accountId;
    }

    // Record cash movement back
    const txData = {
      accountId: accountId,
      date: data.date,
      type: advance.type === 'Lent' ? 'Income' : 'Expense',
      category: advance.type === 'Lent' ? 'Advance Repayment Received' : 'Advance Repayment Paid',
      amount: repayAmount,
      description: 'Repayment: ' + advance.personName
    };
    
    const txResult = addTransaction(txData);
    if (!txResult.success) {
      return { success: false, error: 'Failed to record cash movement: ' + txResult.error };
    }

    sheet.getRange(rowIndex, 5).setValue(newOutstanding);
    sheet.getRange(rowIndex, 9).setValue(newStatus);

    invalidateAllCaches();
    return { success: true };
  } catch (e) {
    Logger.log('Error in repayAdvance: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Increases the outstanding amount of an existing advance (Top Up).
 * @param {Object} data - { id, amount, date, accountId }
 * @returns {Object}
 */
function topupAdvance(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ADVANCES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, error: 'Advances sheet empty' };

    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    let rowIndex = -1;
    let advance = null;

    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === data.id) {
        rowIndex = i + 2;
        advance = {
          personName: rows[i][1],
          type: rows[i][2],
          initialAmount: safeToNumber(rows[i][3]),
          outstanding: safeToNumber(rows[i][4])
        };
        break;
      }
    }

    if (rowIndex === -1) return { success: false, error: 'Advance not found' };

    const topupAmount = parseFloat(data.amount);
    if (topupAmount <= 0) return { success: false, error: 'Amount must be greater than 0' };
    
    const newOutstanding = advance.outstanding + topupAmount;
    const newInitialAmount = advance.initialAmount + topupAmount;

    let accountId = data.accountId;
    if (accountId === 'CASH') {
      accountId = getOrCreateCashAccount();
      data.accountId = accountId;
    }

    // Record cash movement
    const txData = {
      accountId: accountId,
      date: data.date,
      type: advance.type === 'Lent' ? 'Expense' : 'Income',
      category: advance.type === 'Lent' ? 'Advance Lent' : 'Advance Borrowed',
      amount: topupAmount,
      description: 'Top-up: ' + advance.personName
    };
    
    const txResult = addTransaction(txData);
    if (!txResult.success) {
      return { success: false, error: 'Failed to record cash movement: ' + txResult.error };
    }

    sheet.getRange(rowIndex, 4).setValue(newInitialAmount);
    sheet.getRange(rowIndex, 5).setValue(newOutstanding);
    sheet.getRange(rowIndex, 9).setValue('Active');

    invalidateAllCaches();
    return { success: true };
  } catch (e) {
    Logger.log('Error in topupAdvance: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Deletes an advance without reverting transactions.
 * @param {string} advanceId 
 * @returns {Object}
 */
function deleteAdvance(advanceId) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ADVANCES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, error: 'Sheet empty' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < data.length; i++) {
      if (data[i][0] === advanceId) {
        sheet.deleteRow(i + 2);
        invalidateAllCaches();
        return { success: true };
      }
    }
    return { success: false, error: 'Advance not found' };
  } catch (e) {
    Logger.log('Error in deleteAdvance: ' + e.message);
    return { success: false, error: e.message };
  }
}
// getAccountSummaryData is defined in AccountSummary.gs — do NOT duplicate here.

// ========================================================================
//  DAILY AND WEEKLY SUMMARIES
// ========================================================================

/**
 * Returns available years from transactions in descending order.
 */
function getAvailableYears() {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [new Date().getFullYear()];
    
    const data = sheet.getRange(2, 3, sheet.getLastRow() - 1, 1).getValues();
    const yearSet = {};
    for (let i = 0; i < data.length; i++) {
      if (!data[i][0]) continue;
      const d = parseDateOnly(data[i][0]);
      if (d) {
        yearSet[d.getFullYear()] = true;
      }
    }
    
    const currentYear = new Date().getFullYear();
    yearSet[currentYear] = true;
    
    const years = Object.keys(yearSet).map(Number).sort(function(a, b) { return b - a; });
    return years;
  } catch (e) {
    Logger.log('Error in getAvailableYears: ' + e.message);
    return [new Date().getFullYear()];
  }
}

function getDailySummaryData(startDateStr, endDateStr) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const tz = Session.getScriptTimeZone();

    const dayMap = {};
    const now = new Date();
    const start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
    const end = endDateStr ? parseDateOnly(endDateStr) : now;

    start.setHours(0,0,0,0);
    end.setHours(0,0,0,0);

    const tempDate = new Date(start.getTime());
    while (tempDate <= end) {
      const key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
      const label = Utilities.formatDate(tempDate, tz, 'dd MMM');
      dayMap[key] = { month: label, income: 0, expense: 0, savings: 0 };
      tempDate.setDate(tempDate.getDate() + 1);
    }

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;

      const key = Utilities.formatDate(txDate, tz, 'yyyy-MM-dd');
      if (!dayMap[key]) return;

      const type = safeToString(row[3]);
      const amount = safeToNumber(row[5]);

      if (type === 'Income') dayMap[key].income += amount;
      else if (type === 'Expense') dayMap[key].expense += amount;
    });

    const result = [];
    const keys = Object.keys(dayMap).sort();
    keys.forEach(function (key) {
      const entry = dayMap[key];
      entry.income = Math.round(entry.income * 100) / 100;
      entry.expense = Math.round(entry.expense * 100) / 100;
      entry.savings = Math.round((entry.income - entry.expense) * 100) / 100;
      result.push(entry);
    });
    return result;
  } catch (e) {
    Logger.log('Error in getDailySummaryData: ' + e.message);
    return [];
  }
}

function getWeeklySummaryData(startDateStr, endDateStr) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const tz = Session.getScriptTimeZone();

    const weekMap = {};
    const now = new Date();
    const start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 83); // default ~12 weeks
    const end = endDateStr ? parseDateOnly(endDateStr) : now;

    start.setHours(0,0,0,0);
    end.setHours(0,0,0,0);

    // Align start to the beginning of its week (Sunday)
    const tempDate = new Date(start.getFullYear(), start.getMonth(), start.getDate() - start.getDay());

    while (tempDate <= end) {
      const weekEnd = new Date(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate() + 6);
      const key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
      const label = Utilities.formatDate(tempDate, tz, 'dd MMM') + ' - ' + Utilities.formatDate(weekEnd, tz, 'dd MMM');
      
      weekMap[key] = { month: label, startMs: tempDate.getTime(), endMs: weekEnd.getTime(), income: 0, expense: 0, savings: 0 };
      tempDate.setDate(tempDate.getDate() + 7);
    }

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;

      const type = safeToString(row[3]);
      const amount = safeToNumber(row[5]);
      const txTime = txDate.getTime();

      Object.keys(weekMap).forEach(function(key) {
         const w = weekMap[key];
         if (txTime >= w.startMs && txTime <= w.endMs) {
           if (type === 'Income') w.income += amount;
           else if (type === 'Expense') w.expense += amount;
         }
      });
    });

    const result = [];
    const keys = Object.keys(weekMap).sort();
    keys.forEach(function (key) {
      const entry = weekMap[key];
      entry.income = Math.round(entry.income * 100) / 100;
      entry.expense = Math.round(entry.expense * 100) / 100;
      entry.savings = Math.round((entry.income - entry.expense) * 100) / 100;
      result.push({ month: entry.month, income: entry.income, expense: entry.expense, savings: entry.savings });
    });
    return result;
  } catch (e) {
    Logger.log('Error in getWeeklySummaryData: ' + e.message);
    return [];
  }
}

// ========================================================================
//  SMART REMINDERS
// ========================================================================

function getSmartReminders() {
  try {
    const reminders = [];
    const now = new Date();
    now.setHours(0,0,0,0);
    
    // 1. Check Budgets
    const budgets = getBudgets();
    budgets.forEach(function(b) {
      if (b.status === 'over') {
        reminders.push({ type: 'danger', icon: 'fa-triangle-exclamation', message: `Budget Exceeded: ${b.category} (${(b.spent/b.monthlyLimit*100).toFixed(0)}%)` });
      } else if (b.status === 'warning') {
        reminders.push({ type: 'warning', icon: 'fa-circle-exclamation', message: `Budget Warning: ${b.category} is almost depleted (${(b.spent/b.monthlyLimit*100).toFixed(0)}%)` });
      }
    });

    // 2. Check Overdue Advances (Lent/Borrowed)
    const advances = getAdvances();
    advances.forEach(function(adv) {
      if (adv.status === 'Active' && adv.dueDate) {
         const dueDate = parseDateOnly(adv.dueDate);
         if (dueDate && dueDate.getTime() < now.getTime()) {
            reminders.push({ type: 'danger', icon: 'fa-hand-holding-dollar', message: `Overdue ${adv.type === 'Lent' ? 'Collection' : 'Payment'}: ${adv.personName}` });
         } else if (dueDate && dueDate.getTime() >= now.getTime() && (dueDate.getTime() - now.getTime()) / (1000 * 3600 * 24) <= 7) {
            reminders.push({ type: 'warning', icon: 'fa-clock', message: `Upcoming ${adv.type === 'Lent' ? 'Collection' : 'Payment'}: ${adv.personName} (Due in ${Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 3600 * 24))} days)` });
         }
      }
    });


    // 4. Check Loan EMIs
    const loans = getLoans();
    loans.forEach(function(loan) {
      if (loan.remainingBalance <= 0 || !loan.startDate) return;
      const startD = parseDateOnly(loan.startDate);
      if (!startD) return;
      
      const emiDay = startD.getDate();
      let emiThisMonth = new Date(now.getFullYear(), now.getMonth(), emiDay);
      emiThisMonth.setHours(0,0,0,0);
      
      let diffDays = (emiThisMonth.getTime() - now.getTime()) / (1000 * 3600 * 24);
      
      // If we are past the 15th day after EMI, look at next month's EMI
      if (diffDays <= -15) {
        emiThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, emiDay);
        emiThisMonth.setHours(0,0,0,0);
        diffDays = (emiThisMonth.getTime() - now.getTime()) / (1000 * 3600 * 24);
      }
      
      if (diffDays < 0 && diffDays > -15) {
         reminders.push({ type: 'danger', icon: 'fa-building-columns', message: `Overdue EMI: ${loan.name} (Was due on ${emiThisMonth.toLocaleDateString('en-GB')})` });
      } else if (diffDays <= 7 && diffDays >= 0) {
         reminders.push({ type: 'warning', icon: 'fa-building-columns', message: `Upcoming EMI: ${loan.name} (Due in ${Math.ceil(diffDays)} days)` });
      }
    });

    return reminders;
  } catch (e) {
    Logger.log('Error in getSmartReminders: ' + e.message);
    return [];
  }
}


function migrateToSaaSMode() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetsToMigrate = [
    { name: SHEET_NAMES.ACCOUNTS, colCount: 8 },
    { name: SHEET_NAMES.TRANSACTIONS, colCount: 12 },
    { name: SHEET_NAMES.CATEGORIES, colCount: 3 },
    { name: SHEET_NAMES.ACCOUNT_TYPES, colCount: 2 },
    { name: SHEET_NAMES.BUDGETS, colCount: 9 },
    { name: SHEET_NAMES.SAVINGS_GOALS, colCount: 9 },
    { name: SHEET_NAMES.LOANS, colCount: 9 },
    { name: SHEET_NAMES.ADVANCES, colCount: 11 },
    { name: SHEET_NAMES.RECURRING_TRANSACTIONS, colCount: 11 }
  ];
  
  const ownerEmail = Session.getActiveUser().getEmail() || 'owner@example.com';
  
  sheetsToMigrate.forEach(config => {
    const sheet = ss.getSheetByName(config.name);
    if (!sheet) return;
    
    // Check if column already added
    const headerRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    if (headerRow[headerRow.length - 1] === 'UserEmail') return;
    
    // Add header
    sheet.getRange(1, config.colCount + 1).setValue('UserEmail').setFontWeight('bold');
    
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const emailColumn = [];
      for (let i = 2; i <= lastRow; i++) {
        emailColumn.push([ownerEmail]);
      }
      sheet.getRange(2, config.colCount + 1, lastRow - 1, 1).setValues(emailColumn);
    }
  });
}


function getYearlySummaryData(startDateStr, endDateStr) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    const tz = Session.getScriptTimeZone();

    const yearMap = {};
    const now = new Date();
    const start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear() - 2, 0, 1); // default ~3 years
    const end = endDateStr ? parseDateOnly(endDateStr) : now;

    const startYear = start.getFullYear();
    const endYear = end.getFullYear();

    for (let year = startYear; year <= endYear; year++) {
      const key = year.toString();
      yearMap[key] = { month: key, income: 0, expense: 0, savings: 0 };
    }

    data.forEach(function (row) {
      if (row[0] === '' || row[0] === null) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;

      const key = txDate.getFullYear().toString();
      if (yearMap[key]) {
        const type = safeToString(row[3]);
        const amount = safeToNumber(row[5]);
        if (type === 'Income') {
          yearMap[key].income += amount;
          yearMap[key].savings += amount;
        } else if (type === 'Expense') {
          yearMap[key].expense += amount;
          yearMap[key].savings -= amount;
        }
      }
    });

    const result = [];
    for (let key in yearMap) {
      if (yearMap.hasOwnProperty(key)) {
        result.push(yearMap[key]);
      }
    }
    return result;
  } catch (e) {
    Logger.log('Error in getYearlySummaryData: ' + e.message);
    return [];
  }
}
function getActiveUserEmail() {
  if (CURRENT_API_USER_EMAIL) return CURRENT_API_USER_EMAIL;
  const custom = PropertiesService.getUserProperties().getProperty('overrideEmail');
  return custom ? custom : (Session.getActiveUser().getEmail() || 'Local/Anonymous User');
}

function changePassword(email, oldPassword, newPassword) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    if (!usersSheet) return { success: false, message: 'System not setup' };

    const usersData = usersSheet.getDataRange().getValues();
    const oldHashed = hashPassword(oldPassword);
    const newHashed = hashPassword(newPassword);
    const targetEmail = String(email || '').trim().toLowerCase();

    for (let i = 1; i < usersData.length; i++) {
      const rowEmail = String(usersData[i][0] || '').trim().toLowerCase();
      if (rowEmail === targetEmail) {
        if (usersData[i][1] === oldHashed) {
          usersSheet.getRange(i + 1, 2).setValue(newHashed);
          return { success: true, message: 'Password updated successfully' };
        } else {
          return { success: false, message: 'Incorrect old password' };
        }
      }
    }
    return { success: false, message: 'User not found' };
  } catch(e) {
    return { success: false, message: e.message };
  }
}

// ========================================================================
//  FINAL PLAN ADDITIONS (Bulk Import, Tax, Reconciliation, Investments)
// ========================================================================

function getInvestments() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
    if (!sheet || sheet.getLastRow() < 2) return [];
    
    // Read up to 9 columns: 'InvestmentID', 'Name', 'InvestmentType', 'InvestedAmount', 'CurrentValue', 'ProfitLoss', 'Date', 'Notes', 'LinkedAccountID'
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();
    
    return data
      .filter(row => row[0] !== '' && row[0] !== null)
      .map(row => ({
        InvestmentID: safeToString(row[0]),
        Name: safeToString(row[1]),
        InvestmentType: safeToString(row[2]),
        InvestedAmount: safeToNumber(row[3]),
        CurrentValue: safeToNumber(row[4]),
        ProfitLoss: safeToNumber(row[5]),
        Date: parseAndSerializeDateOnly(row[6]),
        Notes: safeToString(row[7]),
        LinkedAccountID: safeToString(row[8])
      }));
  } catch (e) {
    Logger.log('Error getting investments: ' + e.message);
    return [];
  }
}

/**
 * Updates an investment's InvestedAmount automatically from transactions.
 * @private
 */
function _updateInvestmentAmount(investmentId, amountChange) {
  if (!investmentId || !amountChange) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
    if (!sheet || sheet.getLastRow() < 2) return;
    
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
    const rowIndex = _findRowIndex(data, investmentId, 0);
    
    if (rowIndex !== -1) {
      const currentAmount = safeToNumber(data[rowIndex][3]); // InvestedAmount is col D (idx 3)
      const newAmount = currentAmount + amountChange;
      sheet.getRange(rowIndex + 2, 4).setValue(newAmount);
      
      // Also update profit/loss since InvestedAmount changed
      const currentValue = safeToNumber(data[rowIndex][4]);
      const newPl = currentValue - newAmount;
      sheet.getRange(rowIndex + 2, 6).setValue(newPl);
    }
  } catch (e) {
    Logger.log('Error updating investment amount: ' + e.message);
  }
}

// Existing addInvestment retained
// Deprecated editInvestment function removed to avoid duplication.
function addInvestment(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
    if (!sheet) return { success: false, message: 'Investments sheet missing' };
    
    const invId = getNextSequentialId('INV');
    const pl = parseFloat(data.CurrentValue) - parseFloat(data.InvestedAmount);
    
    // ['InvestmentID', 'Name', 'InvestmentType', 'InvestedAmount', 'CurrentValue', 'ProfitLoss', 'Date', 'Notes', 'LinkedAccountID']
    sheet.appendRow([
      invId, data.Name, data.InvestmentType, data.InvestedAmount, data.CurrentValue, pl, createDateOnlyForSheet(new Date()), '', data.LinkedAccountID || ''
    ]);
    return { success: true, message: 'Investment added' };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

function deleteInvestment(id) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
    if (!sheet) return { success: false, message: 'Investments sheet missing' };
    
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === id) {
        sheet.deleteRow(i + 1);
        return { success: true, message: 'Investment deleted' };
      }
    }
    return { success: false, message: 'Investment not found' };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

/**
 * Deposits an amount into an investment cumulatively and logs historical transaction.
 * Supports both standalone investments (INV_...) and account-based investments (ACC_...).
 * @param {Object} depositData - { investmentId, amount, date, frequency, fundingAccountId, remarks, updateCurrentValue }
 * @returns {Object} { success, message, newTotalInvested }
 */
function depositToInvestment(depositData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const invId = safeToString(depositData.investmentId);
    const amount = safeToNumber(depositData.amount);
    const dateStr = depositData.date || createDateOnlyForSheet(new Date());
    const frequency = safeToString(depositData.frequency || 'Monthly');
    const fundingAccountId = safeToString(depositData.fundingAccountId || '');
    const remarks = safeToString(depositData.remarks || '').trim();
    const updateCurrentVal = depositData.updateCurrentValue !== false;

    if (!invId || amount <= 0) {
      return { success: false, message: 'Valid investment and positive amount are required.' };
    }

    let investmentName = '';
    let newTotalInvested = 0;

    // Case A: Standalone investment from INVESTMENTS sheet
    if (!invId.startsWith('ACC_')) {
      const invSheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
      if (!invSheet || invSheet.getLastRow() < 2) {
        return { success: false, message: 'Investments sheet not found.' };
      }
      const invData = invSheet.getRange(2, 1, invSheet.getLastRow() - 1, 9).getValues();
      const rowIndex = _findRowIndex(invData, invId, 0);
      if (rowIndex === -1) {
        return { success: false, message: 'Investment not found: ' + invId };
      }

      const rowNum = rowIndex + 2;
      investmentName = safeToString(invData[rowIndex][1]);
      const prevInvested = safeToNumber(invData[rowIndex][3]);
      const prevCurrentVal = safeToNumber(invData[rowIndex][4]);

      newTotalInvested = prevInvested + amount;
      const newCurrentVal = updateCurrentVal ? (prevCurrentVal + amount) : prevCurrentVal;
      const newPL = newCurrentVal - newTotalInvested;

      invSheet.getRange(rowNum, 4).setValue(newTotalInvested);
      invSheet.getRange(rowNum, 5).setValue(newCurrentVal);
      invSheet.getRange(rowNum, 6).setValue(newPL);
    } else {
      // Case B: Account-based investment (e.g. ACC_ACC1 or Sukanya Samriddhi Yojana)
      const realAccId = invId.replace(/^ACC_/, '');
      const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
      if (!accSheet || accSheet.getLastRow() < 2) {
        return { success: false, message: 'Accounts sheet not found.' };
      }
      const accData = accSheet.getRange(2, 1, accSheet.getLastRow() - 1, 8).getValues();
      const rowIndex = _findRowIndex(accData, realAccId, 0);
      if (rowIndex === -1) {
        return { success: false, message: 'Account investment not found: ' + realAccId };
      }

      const rowNum = rowIndex + 2;
      investmentName = safeToString(accData[rowIndex][1]);
      const prevOpening = safeToNumber(accData[rowIndex][3]);
      const prevCurrent = safeToNumber(accData[rowIndex][4]);

      newTotalInvested = prevOpening + amount;
      const newCurrent = prevCurrent + amount;

      accSheet.getRange(rowNum, 4).setValue(newTotalInvested);
      accSheet.getRange(rowNum, 5).setValue(newCurrent);
    }

    // Record transaction entry for full historical tracking
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (txSheet) {
      const txDate = parseAndSerializeDateOnly(dateStr) || createDateOnlyForSheet(new Date());
      const desc = remarks || (frequency + ' deposit for ' + investmentName);
      const tag = frequency;

      if (fundingAccountId) {
        const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
        const accData = accSheet ? accSheet.getRange(2, 1, Math.max(accSheet.getLastRow() - 1, 1), 8).getValues() : [];
        const accIndex = _findRowIndex(accData, fundingAccountId, 0);

        let fundingBal = 0;
        if (accIndex !== -1) {
          const curBal = safeToNumber(accData[accIndex][4]);
          fundingBal = curBal - amount;
          accSheet.getRange(accIndex + 2, 5).setValue(fundingBal);
        }

        const txId = getNextSequentialId('EXP');
        txSheet.appendRow([
          txId, fundingAccountId, txDate, 'Expense', 'Investment', amount,
          desc, fundingBal, '', '', '', '', Session.getActiveUser().getEmail(), '', tag,
          'Investment Deposit', investmentName, 'Auto Debit', 0, 0, invId
        ]);
      } else {
        const txId = getNextSequentialId('INV_DEP');
        txSheet.appendRow([
          txId, '', txDate, 'Expense', 'Investment', amount,
          desc, 0, '', '', '', '', Session.getActiveUser().getEmail(), '', tag,
          'Investment Deposit', investmentName, '', 0, 0, invId
        ]);
      }
    }

    invalidateAllCaches();
    return {
      success: true,
      message: '₹' + amount.toLocaleString('en-IN') + ' deposited into ' + investmentName + '! Total Invested: ₹' + newTotalInvested.toLocaleString('en-IN'),
      newTotalInvested: newTotalInvested
    };
  } catch (e) {
    Logger.log('Error in depositToInvestment: ' + e.message);
    return { success: false, message: 'Error processing deposit: ' + e.message };
  }
}


function getImportHistory() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.IMPORT_HISTORY);
    if (!sheet) return [];
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];
    
    const headers = data[0];
    const results = [];
    for (let i = data.length - 1; i >= 1; i--) {
      const row = data[i];
      if (!row[0]) continue;
      const h = {};
      headers.forEach((hdr, idx) => h[hdr] = row[idx]);
      results.push(h);
    }
    return results;
  } catch (e) {
    return [];
  }
}

function uploadAttachment(base64Data, filename, mimeType) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const fileId = ss.getId();
    const parents = DriveApp.getFileById(fileId).getParents();
    let parentFolder = DriveApp.getRootFolder();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
    
    // Check/create SmartDash_Attachments folder
    const mainFolderName = 'SmartDash_Attachments';
    let mainFolder;
    const mfIter = parentFolder.getFoldersByName(mainFolderName);
    if (mfIter.hasNext()) {
      mainFolder = mfIter.next();
    } else {
      mainFolder = parentFolder.createFolder(mainFolderName);
    }
    
    // Check/create Year-Month subfolder
    const now = new Date();
    const yearMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    let subFolder;
    const sfIter = mainFolder.getFoldersByName(yearMonth);
    if (sfIter.hasNext()) {
      subFolder = sfIter.next();
    } else {
      subFolder = mainFolder.createFolder(yearMonth);
    }
    
    // Decode and save file
    const data = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(data, mimeType, filename);
    const newFile = subFolder.createFile(blob);
    newFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    const fileIdCreated = newFile.getId();
    const isImage = (mimeType && mimeType.indexOf('image/') === 0) || /\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(filename || '');
    const directUrl = isImage ? ('https://drive.google.com/thumbnail?id=' + fileIdCreated + '&sz=w1000') : newFile.getUrl();
    const safeName = encodeURIComponent(filename || 'file');
    const downloadUrl = 'https://drive.google.com/uc?export=download&id=' + fileIdCreated + '&filename=' + safeName;

    return { success: true, url: directUrl, viewUrl: newFile.getUrl(), downloadUrl: downloadUrl, fileId: fileIdCreated };
  } catch(e) {
    Logger.log('Error uploading attachment: ' + e.message);
    return { success: false, message: e.message };
  }
}

/**
 * Parses and imports bank statements (mocked implementation for CSV parsing).
 */
function parseAndImportBankStatement(csvData, bankType, accountId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const importSheet = ss.getSheetByName(SHEET_NAMES.IMPORT_HISTORY);
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const accSheet = ss.getSheetByName(SHEET_NAMES.ACCOUNTS);
    if (!importSheet || !txSheet || !accSheet) return { success: false, message: 'Required sheets missing.' };

    const importId = getNextSequentialId('IMP');
    const rows = csvData.split(/\r?\n/);
    let importedCount = 0;
    
    // Process CSV rows and map to transactions
    rows.forEach(function(row) {
      if (!row || row.trim() === '') return;
      const cols = row.split(',');
      if (cols.length < 3) return;
      
      const dateStr = cols[0].trim();
      const desc = cols[1].trim();
      const amount = parseFloat(cols[2]);
      if (isNaN(amount)) return;
      
      const type = amount >= 0 ? 'Income' : 'Expense';
      const catObj = _smartCategorize(desc);
      const category = catObj.category;
      
      const txResult = addTransaction({
        accountId: accountId,
        date: dateStr,
        type: type,
        category: category,
        description: desc,
        amount: Math.abs(amount),
        tags: 'Imported'
      });
      
      if (txResult && txResult.success) {
        importedCount++;
      } else {
        Logger.log('Row import failed: ' + (txResult ? txResult.message : 'Unknown error') + ' for row: ' + row);
      }
    });
    
    importSheet.appendRow([importId, bankType || 'BankStatement.csv', createDateOnlyForSheet(new Date()), importedCount, 'Success']);
    invalidateAllCaches();
    return { success: true, message: 'Successfully imported ' + importedCount + ' transactions.' };
  } catch (e) {
    Logger.log('Import error: ' + e.message);
    return { success: false, message: e.message };
  }
}

function _smartCategorize(description) {
  const descLower = description.toLowerCase();
  try {
    const rulesSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.CATEGORIZATION_RULES);
    if (rulesSheet) {
      const data = rulesSheet.getDataRange().getValues();
      for(let i=1; i<data.length; i++) {
        const keyword = data[i][1].toLowerCase();
        if (keyword && descLower.indexOf(keyword) !== -1) {
          return { category: data[i][2] };
        }
      }
    }
  } catch(e) {}
  
  if (descLower.indexOf('swiggy') !== -1 || descLower.indexOf('zomato') !== -1) return { category: 'Food & Dining' };
  if (descLower.indexOf('amazon') !== -1) return { category: 'Shopping' };
  if (descLower.indexOf('salary') !== -1) return { category: 'Salary' };
  return { category: 'Uncategorized' };
}

function rollbackImport(importId) {
  try {
    return { success: true, message: 'Rollback ' + importId + ' simulated successfully.' };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

function reconcileAccount(accountId, statementData) {
  return { success: true, mismatches: [] };
}



// ========================================================================
//  USER PROFILE & PERSONALIZATION LOGIC
// ========================================================================

/**
 * Ensures the ProfilePicture and Name columns exist in the Users sheet.
 * @param {Sheet} sheet - The Users sheet.
 * @returns {Object} Column indices for picCol and nameCol.
 * @private
 */
function _ensureUserColumns(sheet) {
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  
  let picIndex = headers.indexOf('ProfilePicture');
  if (picIndex === -1) {
    sheet.getRange(1, lastCol + 1).setValue('ProfilePicture').setFontWeight('bold');
    picIndex = lastCol;
  }
  
  const currentLastCol = sheet.getLastColumn();
  const newHeaders = sheet.getRange(1, 1, 1, currentLastCol).getValues()[0];
  let nameIndex = newHeaders.indexOf('Name');
  if (nameIndex === -1) {
    sheet.getRange(1, currentLastCol + 1).setValue('Name').setFontWeight('bold');
    nameIndex = currentLastCol;
  }
  
  return {
    picCol: picIndex + 1,
    nameCol: nameIndex + 1
  };
}

/**
 * Converts any Google Drive shareable link to a direct thumbnail rendering URL.
 * @param {string} url - Google Drive URL.
 * @returns {string} Thumbnail URL.
 */
function convertDriveUrlToThumbnail(url, size) {
  if (!url) return '';
  url = String(url).trim();
  if (!url) return '';
  const sz = size ? ('&sz=w' + size) : '&sz=w500';
  if (url.indexOf('thumbnail?id=') !== -1) {
    if (url.indexOf('&sz=') === -1 && url.indexOf('?sz=') === -1) {
      return url + sz;
    }
    return url;
  }
  let fileId = '';
  const matchD = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) {
    fileId = matchD[1];
  } else {
    const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (matchId && matchId[1]) {
      fileId = matchId[1];
    } else {
      const matchLh = url.match(/(?:googleusercontent\.com\/d\/|drive\.google\.com\/open\?id=)([a-zA-Z0-9_-]+)/);
      if (matchLh && matchLh[1]) {
        fileId = matchLh[1];
      }
    }
  }
  if (fileId) {
    return 'https://drive.google.com/thumbnail?id=' + fileId + sz;
  }
  return url;
}

/**
 * Fetches user profile picture, name, and email from the Users sheet.
 * @param {string} email - The email to search.
 * @returns {Object} Profile data or error message.
 */
function getUserProfile(email) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    if (!usersSheet) return { success: false, message: 'System not setup' };

    const cols = _ensureUserColumns(usersSheet);
    const usersData = usersSheet.getDataRange().getValues();
    
    for (let i = 1; i < usersData.length; i++) {
      if (usersData[i][0].toString().trim().toLowerCase() === email.toString().trim().toLowerCase()) {
        const pic = usersData[i][cols.picCol - 1] || '';
        return {
          success: true,
          email: usersData[i][0],
          name: usersData[i][cols.nameCol - 1] || '',
          profilePicture: convertDriveUrlToThumbnail(pic)
        };
      }
    }
    return { success: false, message: 'User not found' };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

/**
 * Updates user email, profile picture, and name across all relevant sheets.
 * @param {string} email - Current email address.
 * @param {string} [newEmail] - Optional new email address.
 * @param {string} [profilePictureUrl] - Optional profile picture URL.
 * @param {string} [name] - Optional name.
 * @returns {Object} Success state and updated data.
 */
function updateUserProfile(email, newEmail, profilePictureUrl, name) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const usersSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    if (!usersSheet) return { success: false, message: 'System not setup' };

    const cols = _ensureUserColumns(usersSheet);
    const usersData = usersSheet.getDataRange().getValues();

    let userRowIndex = -1;
    for (let i = 1; i < usersData.length; i++) {
      if (usersData[i][0].toString().trim().toLowerCase() === email.toString().trim().toLowerCase()) {
        userRowIndex = i + 1;
        break;
      }
    }

    if (userRowIndex === -1) {
      return { success: false, message: 'User not found' };
    }

    // Handle email change
    if (newEmail && newEmail.trim().toLowerCase() !== email.trim().toLowerCase()) {
      const newEmailClean = newEmail.trim();
      
      // Check if new email is already registered
      for (let i = 1; i < usersData.length; i++) {
        if (usersData[i][0].toString().trim().toLowerCase() === newEmailClean.toLowerCase()) {
          return { success: false, message: 'New email is already registered by another user' };
        }
      }

      // Update email in Users sheet
      usersSheet.getRange(userRowIndex, 1).setValue(newEmailClean);
      
      // Update OTPs sheet email references
      const otpSheet = ss.getSheetByName(SHEET_NAMES.OTPS);
      if (otpSheet) {
        const otpVals = otpSheet.getDataRange().getValues();
        for (let r = 1; r < otpVals.length; r++) {
          if (otpVals[r][0].toString().trim().toLowerCase() === email.trim().toLowerCase()) {
            otpSheet.getRange(r + 1, 1).setValue(newEmailClean);
          }
        }
      }

      // Cascade email update across other data sheets
      const sheetsToUpdate = [
        SHEET_NAMES.ACCOUNTS,
        SHEET_NAMES.TRANSACTIONS,
        SHEET_NAMES.BUDGETS,
        SHEET_NAMES.SAVINGS_GOALS,
        SHEET_NAMES.LOANS,
        SHEET_NAMES.ADVANCES,
        SHEET_NAMES.MANUAL_REMINDERS
      ];
      
      sheetsToUpdate.forEach(sheetName => {
        const sh = ss.getSheetByName(sheetName);
        if (sh) {
          const lastCol = sh.getLastColumn();
          if (lastCol > 0) {
            const range = sh.getRange(1, 1, sh.getLastRow(), lastCol);
            const vals = range.getValues();
            const hdrs = vals[0];
            const userEmailCol = hdrs.indexOf('UserEmail');
            if (userEmailCol !== -1) {
              for (let r = 1; r < vals.length; r++) {
                if (vals[r][userEmailCol].toString().trim().toLowerCase() === email.trim().toLowerCase()) {
                  sh.getRange(r + 1, userEmailCol + 1).setValue(newEmailClean);
                }
              }
            }
          }
        }
      });
      
      email = newEmailClean;
    }

    // Handle profile picture update
    if (profilePictureUrl !== undefined && profilePictureUrl !== null) {
      const convertedPic = convertDriveUrlToThumbnail(profilePictureUrl);
      usersSheet.getRange(userRowIndex, cols.picCol).setValue(convertedPic);
    }

    // Handle name update
    if (name !== undefined && name !== null) {
      usersSheet.getRange(userRowIndex, cols.nameCol).setValue(name.trim());
    }

    const currentPic = usersSheet.getRange(userRowIndex, cols.picCol).getValue().toString();
    return {
      success: true,
      message: 'Profile updated successfully',
      email: email,
      name: (name !== undefined && name !== null) ? name.trim() : (usersData[userRowIndex - 1][cols.nameCol - 1] || ''),
      profilePicture: convertDriveUrlToThumbnail(currentPic)
    };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

/**
 * Uploads profile picture to Google Drive in the active workbook's parent directory.
 * If the folder SmartDash_Profile_Pictures does not exist, it is created.
 * @param {string} base64Data - File base64 content.
 * @param {string} filename - Filename.
 * @param {string} mimeType - File mime type.
 * @returns {Object} Upload result containing the direct thumbnail URL.
 */
function uploadProfilePicture(base64Data, filename, mimeType) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const fileId = ss.getId();
    const parents = DriveApp.getFileById(fileId).getParents();
    let parentFolder = DriveApp.getRootFolder();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
    
    // Find or create SmartDash_Profile_Pictures folder in active workbook's directory
    const folderName = 'SmartDash_Profile_Pictures';
    let profileFolder;
    const folderIter = parentFolder.getFoldersByName(folderName);
    if (folderIter.hasNext()) {
      profileFolder = folderIter.next();
    } else {
      profileFolder = parentFolder.createFolder(folderName);
    }
    
    // Decode and save file
    const data = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(data, mimeType, filename);
    const newFile = profileFolder.createFile(blob);
    newFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    
    // Construct public thumbnail URL format
    const directUrl = 'https://drive.google.com/thumbnail?id=' + newFile.getId();
    
    return { success: true, url: directUrl };
  } catch (e) {
    Logger.log('Error uploading profile picture: ' + e.message);
    return { success: false, message: e.message };
  }
}

// Categorization Rules CRUD
function getCategorizationRules() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.CATEGORIZATION_RULES);
    if (!sheet || sheet.getLastRow() < 2) return [];
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
    return data.map(function(row) {
      return {
        id: safeToString(row[0]),
        pattern: safeToString(row[1]),
        category: safeToString(row[2])
      };
    });
  } catch (e) {
    Logger.log('Error in getCategorizationRules: ' + e.message);
    return [];
  }
}

function addCategorizationRule(ruleData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.CATEGORIZATION_RULES);
    if (!sheet) return { success: false, message: 'Rules sheet not found.' };

    const ruleId = getNextSequentialId('RUL');
    const pattern = safeToString(ruleData.pattern).trim();
    const category = safeToString(ruleData.category).trim();

    if (!pattern || !category) {
      return { success: false, message: 'Pattern and Category are required.' };
    }

    sheet.appendRow([ruleId, pattern, category]);
    return { success: true, message: 'Rule added successfully.' };
  } catch (e) {
    Logger.log('Error in addCategorizationRule: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function deleteCategorizationRule(ruleId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.CATEGORIZATION_RULES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Rules sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
    const index = _findRowIndex(data, ruleId, 0);
    if (index === -1) return { success: false, message: 'Rule not found.' };

    sheet.deleteRow(index + 2);
    return { success: true, message: 'Rule deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteCategorizationRule: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

// ========================================================================
//  PROPERTY CRUD
// ========================================================================

function migratePropertySheets() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // 1. Migrate Properties sheet
    const newPropHeaders = [
      'PropertyID', 'PropertyName', 'PropertyType', 'PropertyAddress', 'TotalFloors',
      'PropertyTax', 'Maintenance', 'Repairs', 'WaterCharges', 'SocietyCharges', 'Insurance', 'OtherExpenses', 'UserEmail'
    ];
    let propSheet = ss.getSheetByName(SHEET_NAMES.PROPERTIES);
    if (!propSheet) {
      propSheet = ss.insertSheet(SHEET_NAMES.PROPERTIES);
      propSheet.appendRow(newPropHeaders);
      propSheet.getRange(1, 1, 1, newPropHeaders.length).setFontWeight('bold');
    } else {
      const headers = propSheet.getRange(1, 1, 1, Math.max(1, propSheet.getLastColumn())).getValues()[0];
      const hasType = headers.includes('PropertyType');
      if (!hasType) {
        const lastRow = propSheet.getLastRow();
        let oldRows = [];
        if (lastRow >= 2) {
          oldRows = propSheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
          propSheet.getRange(2, 1, lastRow - 1, propSheet.getLastColumn()).clearContent();
        }
        
        propSheet.getRange(1, 1, 1, newPropHeaders.length).setValues([newPropHeaders]);
        propSheet.getRange(1, 1, 1, newPropHeaders.length).setFontWeight('bold');
        
        if (oldRows.length > 0) {
          const newRows = oldRows.map(row => {
            const newRow = new Array(newPropHeaders.length).fill('');
            newRow[0] = row[0]; // PropertyID
            newRow[1] = row[1]; // PropertyName
            newRow[2] = 'Building'; // Default PropertyType
            newRow[3] = ''; // PropertyAddress
            newRow[4] = 0; // TotalFloors
            newRow[5] = row[2]; // PropertyTax
            newRow[6] = row[3]; // Maintenance
            newRow[7] = row[4]; // Repairs
            newRow[8] = row[5]; // WaterCharges
            newRow[9] = row[6]; // SocietyCharges
            newRow[10] = row[7]; // Insurance
            newRow[11] = row[8]; // OtherExpenses
            newRow[12] = row[9]; // UserEmail
            return newRow;
          });
          propSheet.getRange(2, 1, newRows.length, newPropHeaders.length).setValues(newRows);
        }
      }
    }

    // 2. Migrate PropertyUnits sheet
    const newUnitHeaders = [
      'UnitID', 'PropertyID', 'FloorName', 'UnitName', 'Status',
      'TenantPhoto', 'TenantName', 'FathersName', 'TenantMobile', 'AltMobile', 'Email', 'AadhaarNo', 'PANNo', 'Occupation', 'CompanyName',
      'AadhaarFront', 'AadhaarBack', 'PAN', 'Agreement', 'PoliceVerification', 'OtherDocuments',
      'MoveInDate', 'AgreementStartDate', 'AgreementEndDate', 'RentDueDate', 'AdditionalNotes',
      'MonthlyRent', 'SecurityDeposit', 'MaintenanceCharges', 'ParkingCharges', 'WaterCharges',
      'PerUnitRate', 'InitialMeterReading', 'InitialMeterPhoto',
      'LateFee', 'AdvanceRent', 'NoticePeriod', 'MeterNumber', 'OtherCharges', 'Discounts'
    ];
    let unitSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    if (!unitSheet) {
      unitSheet = ss.insertSheet(SHEET_NAMES.PROPERTY_UNITS);
      unitSheet.appendRow(newUnitHeaders);
      unitSheet.getRange(1, 1, 1, newUnitHeaders.length).setFontWeight('bold');
    } else {
      const headers = unitSheet.getRange(1, 1, 1, Math.max(1, unitSheet.getLastColumn())).getValues()[0];
      const hasFloor = headers.includes('FloorName');
      if (!hasFloor) {
        const lastRow = unitSheet.getLastRow();
        let oldRows = [];
        if (lastRow >= 2) {
          oldRows = unitSheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
          unitSheet.getRange(2, 1, lastRow - 1, unitSheet.getLastColumn()).clearContent();
        }
        
        unitSheet.getRange(1, 1, 1, newUnitHeaders.length).setValues([newUnitHeaders]);
        unitSheet.getRange(1, 1, 1, newUnitHeaders.length).setFontWeight('bold');
        
        if (oldRows.length > 0) {
          const newRows = oldRows.map(row => {
            const newRow = new Array(newUnitHeaders.length).fill('');
            newRow[0] = row[0]; // UnitID
            newRow[1] = row[1]; // PropertyID
            newRow[2] = 'Ground Floor'; // Default FloorName
            newRow[3] = row[2]; // UnitName
            
            let status = row[3] || 'Self Occupied';
            if (status === 'Rented') status = 'Rental';
            newRow[4] = status; // Status
            
            newRow[5] = ''; // TenantPhoto
            newRow[6] = row[4]; // TenantName
            newRow[7] = ''; // FathersName
            newRow[8] = row[5]; // TenantMobile
            newRow[9] = ''; // AltMobile
            newRow[10] = ''; // Email
            newRow[11] = ''; // AadhaarNo
            newRow[12] = ''; // PANNo
            newRow[13] = ''; // Occupation
            newRow[14] = ''; // CompanyName
            newRow[15] = row[11]; // AadhaarFront
            newRow[16] = row[12]; // AadhaarBack
            newRow[17] = row[13]; // PAN
            newRow[18] = row[14]; // Agreement
            newRow[19] = ''; // PoliceVerification
            newRow[20] = ''; // OtherDocuments
            newRow[21] = ''; // MoveInDate
            newRow[22] = row[8]; // RentStartDate -> AgreementStartDate
            newRow[23] = ''; // AgreementEndDate
            newRow[24] = row[9]; // RentDueDate
            newRow[25] = row[10]; // AdditionalNotes
            newRow[26] = row[6]; // MonthlyRent
            newRow[27] = row[7]; // SecurityDeposit
            newRow[28] = 0; // MaintenanceCharges
            newRow[29] = 0; // ParkingCharges
            newRow[30] = 0; // WaterCharges
            newRow[31] = row[15]; // PerUnitRate
            newRow[32] = row[16]; // InitialMeterReading
            newRow[33] = row[17]; // InitialMeterPhoto
            newRow[34] = 0; // LateFee
            newRow[35] = 0; // AdvanceRent
            newRow[36] = ''; // NoticePeriod
            newRow[37] = ''; // MeterNumber
            newRow[38] = row[18]; // OtherCharges
            newRow[39] = row[19]; // Discounts
            return newRow;
          });
          unitSheet.getRange(2, 1, newRows.length, newUnitHeaders.length).setValues(newRows);
        }
      }
    }
    invalidateAllCaches();
  } catch (e) {
    Logger.log('Error in migratePropertySheets: ' + e.message);
  }
}

function createDefaultPropertyCategories(propType) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let catSheet = ss.getSheetByName(SHEET_NAMES.CATEGORIES);
    if (!catSheet) return;
    
    const existingCats = catSheet.getRange(2, 2, Math.max(1, catSheet.getLastRow() - 1), 1).getValues().map(r => safeToString(r[0]).toLowerCase());
    
    let categoriesToAdd = [];
    if (propType === 'Plot') {
      categoriesToAdd = ['Property Tax'];
    } else {
      categoriesToAdd = [
        'Property Tax', 'Electricity Bill', 'Water Bill', 'Sewage Charges', 
        'Maintenance', 'Cleaning', 'Security Charges', 'Repair & Maintenance', 
        'Society Charges', 'Insurance', 'Other Expenses'
      ];
    }
    
    categoriesToAdd.forEach(cat => {
      if (!existingCats.includes(cat.toLowerCase())) {
        const catId = getNextSequentialId('CAT');
        catSheet.appendRow([catId, cat, 'Expense']);
      }
    });
  } catch (e) {
    Logger.log('Error in createDefaultPropertyCategories: ' + e.message);
  }
}

function getPropertyBundle() {
  return {
    properties: getProperties(),
    propertyUnits: getPropertyUnits(),
    electricityReadings: getElectricityReadings(),
    rentPaidStatus: getRentPaidStatus(),
    rentRecords: getRentRecords(),
    allRentTransactions: getAllRentTransactions()
  };
}

function getProperties() {
  try {
    migratePropertySheets();
    return getCachedData('properties_v2_' + getActiveUserEmail(), function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PROPERTIES);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(13, sheet.getLastColumn())).getValues();
      const userEmail = getActiveUserEmail();
      const activeEmail = (userEmail || '').trim().toLowerCase();
      const mapRow = function (row) {
        return {
          id: safeToString(row[0]),
          name: safeToString(row[1]),
          type: safeToString(row[2]) || 'Building',
          address: safeToString(row[3]),
          totalFloors: safeToNumber(row[4]),
          propertyTax: safeToNumber(row[5]),
          maintenance: safeToNumber(row[6]),
          repairs: safeToNumber(row[7]),
          waterCharges: safeToNumber(row[8]),
          societyCharges: safeToNumber(row[9]),
          insurance: safeToNumber(row[10]),
          otherExpenses: safeToNumber(row[11]),
          userEmail: safeToString(row[12])
        };
      };

      const nonEmpty = data.filter(function (row) { return !!row[0]; });
      const filtered = nonEmpty.filter(function (row) {
        const rowEmail = safeToString(row[12]).trim().toLowerCase();
        return !rowEmail || !activeEmail || activeEmail === 'local/anonymous user' || rowEmail === activeEmail;
      });
      const finalRows = filtered.length > 0 ? filtered : nonEmpty;
      return finalRows.map(mapRow);
    }, 120);
  } catch (e) {
    Logger.log('Error in getProperties: ' + e.message);
    return [];
  }
}

function addProperty(data) {
  try {
    migratePropertySheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAMES.PROPERTIES);
    
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAMES.PROPERTIES);
      const headers = ['PropertyID', 'PropertyName', 'PropertyType', 'PropertyAddress', 'TotalFloors', 'PropertyTax', 'Maintenance', 'Repairs', 'WaterCharges', 'SocietyCharges', 'Insurance', 'OtherExpenses', 'UserEmail'];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }

    const propId = getNextSequentialId('PROP');
    const userEmail = getActiveUserEmail();
    const propType = safeToString(data.type || 'Building').trim();
    createDefaultPropertyCategories(propType);

    sheet.appendRow([
      propId,
      safeToString(data.name).trim(),
      propType,
      safeToString(data.address).trim(),
      safeToNumber(data.totalFloors),
      safeToNumber(data.propertyTax),
      safeToNumber(data.maintenance),
      safeToNumber(data.repairs),
      safeToNumber(data.waterCharges),
      safeToNumber(data.societyCharges),
      safeToNumber(data.insurance),
      safeToNumber(data.otherExpenses),
      userEmail
    ]);

    if (data.units && data.units.length > 0) {
      data.units.forEach(unit => {
        addPropertyUnit({
          propertyId: propId,
          floorName: unit.floorName,
          name: unit.name,
          usageType: 'Vacant'
        });
      });
    }

    invalidateAllCaches();
    return { success: true, message: 'Property added successfully.', propertyId: propId };
  } catch (e) {
    Logger.log('Error in addProperty: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function editProperty(propertyId, updatedData) {
  try {
    migratePropertySheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PROPERTIES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Properties sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 13).getValues();
    const index = _findRowIndex(data, propertyId, 0);
    if (index === -1) return { success: false, message: 'Property not found.' };

    const rowNum = index + 2;
    sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.name).trim());
    sheet.getRange(rowNum, 3).setValue(safeToString(updatedData.type || 'Building').trim());
    sheet.getRange(rowNum, 4).setValue(safeToString(updatedData.address).trim());
    sheet.getRange(rowNum, 5).setValue(safeToNumber(updatedData.totalFloors));
    sheet.getRange(rowNum, 6).setValue(safeToNumber(updatedData.propertyTax));
    sheet.getRange(rowNum, 7).setValue(safeToNumber(updatedData.maintenance));
    sheet.getRange(rowNum, 8).setValue(safeToNumber(updatedData.repairs));
    sheet.getRange(rowNum, 9).setValue(safeToNumber(updatedData.waterCharges));
    sheet.getRange(rowNum, 10).setValue(safeToNumber(updatedData.societyCharges));
    sheet.getRange(rowNum, 11).setValue(safeToNumber(updatedData.insurance));
    sheet.getRange(rowNum, 12).setValue(safeToNumber(updatedData.otherExpenses));

    invalidateAllCaches();
    return { success: true, message: 'Property updated successfully.' };
  } catch (e) {
    Logger.log('Error in editProperty: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function deleteProperty(propertyId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PROPERTIES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Properties sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 13).getValues();
    const index = _findRowIndex(data, propertyId, 0);
    if (index === -1) return { success: false, message: 'Property not found.' };

    sheet.deleteRow(index + 2);
    
    // Delete associated units
    const unitSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    if (unitSheet && unitSheet.getLastRow() > 1) {
      const unitData = unitSheet.getRange(2, 1, unitSheet.getLastRow() - 1, 40).getValues();
      for (let i = unitData.length - 1; i >= 0; i--) {
        if (unitData[i][1] === propertyId) {
          unitSheet.deleteRow(i + 2);
        }
      }
    }

    invalidateAllCaches();
    return { success: true, message: 'Property deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deleteProperty: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

// ========================================================================
//  PROPERTY UNIT CRUD
// ========================================================================

function repairCorruptedPropertyUnits() {
  // Deprecated: This function was causing data corruption for valid units named 'Ground Floor'.
}

function getPropertyUnits() {
  try {
    migratePropertySheets();
    repairCorruptedPropertyUnits();
    return getCachedData('propertyUnits_' + getActiveUserEmail(), function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(40, sheet.getLastColumn())).getValues();
      const props = getProperties();
      const propIds = new Set(props.map(p => String(p.id)));
      
      return data
        .filter(row => row[0] !== '' && (propIds.size === 0 || propIds.has(String(row[1]))))
        .map(row => {
          return {
            id: safeToString(row[0]),
            propertyId: safeToString(row[1]),
            floorName: safeToString(row[2]) || 'Ground Floor',
            name: safeToString(row[3]),
            usageType: safeToString(row[4]) || 'Self Occupied',
            tenantPhoto: convertDriveUrlToThumbnail(safeToString(row[5])),
            tenantName: safeToString(row[6]),
            fathersName: safeToString(row[7]),
            tenantMobile: safeToString(row[8]),
            altMobile: safeToString(row[9]),
            email: safeToString(row[10]),
            aadhaarNo: safeToString(row[11]),
            panNo: safeToString(row[12]),
            occupation: safeToString(row[13]),
            companyName: safeToString(row[14]),
            aadhaarFront: safeToString(row[15]),
            aadhaarBack: safeToString(row[16]),
            pan: safeToString(row[17]),
            agreement: safeToString(row[18]),
            policeVerification: safeToString(row[19]),
            otherDocuments: safeToString(row[20]),
            moveInDate: parseAndSerializeDateOnly(row[21]),
            rentStartDate: parseAndSerializeDateOnly(row[22]),
            agreementEndDate: parseAndSerializeDateOnly(row[23]),
            rentDueDate: safeToString(row[24]),
            additionalNotes: safeToString(row[25]),
            monthlyRent: safeToNumber(row[26]),
            securityDeposit: safeToNumber(row[27]),
            maintenanceCharges: safeToNumber(row[28]),
            parkingCharges: safeToNumber(row[29]),
            waterCharges: safeToNumber(row[30]),
            perUnitRate: safeToNumber(row[31]),
            initialMeterReading: safeToNumber(row[32]),
            initialMeterPhoto: safeToString(row[33]),
            lateFee: safeToNumber(row[34]),
            advanceRent: safeToNumber(row[35]),
            noticePeriod: safeToString(row[36]),
            meterNumber: safeToString(row[37]),
            otherCharges: safeToNumber(row[38]),
            discounts: safeToNumber(row[39])
          };
        });
    }, 120);
  } catch (e) {
    Logger.log('Error in getPropertyUnits: ' + e.message);
    return [];
  }
}

function addPropertyUnit(data) {
  try {
    migratePropertySheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAMES.PROPERTY_UNITS);
      const headers = [
        'UnitID', 'PropertyID', 'FloorName', 'UnitName', 'Status',
        'TenantPhoto', 'TenantName', 'FathersName', 'TenantMobile', 'AltMobile', 'Email', 'AadhaarNo', 'PANNo', 'Occupation', 'CompanyName',
        'AadhaarFront', 'AadhaarBack', 'PAN', 'Agreement', 'PoliceVerification', 'OtherDocuments',
        'MoveInDate', 'AgreementStartDate', 'AgreementEndDate', 'RentDueDate', 'AdditionalNotes',
        'MonthlyRent', 'SecurityDeposit', 'MaintenanceCharges', 'ParkingCharges', 'WaterCharges',
        'PerUnitRate', 'InitialMeterReading', 'InitialMeterPhoto',
        'LateFee', 'AdvanceRent', 'NoticePeriod', 'MeterNumber', 'OtherCharges', 'Discounts'
      ];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }

    const unitId = getNextSequentialId('UNIT');

    sheet.appendRow([
      unitId,
      safeToString(data.propertyId).trim(),
      safeToString(data.floorName || 'Ground Floor').trim(),
      safeToString(data.name).trim(),
      safeToString(data.usageType || 'Self Occupied').trim(),
      convertDriveUrlToThumbnail(safeToString(data.tenantPhoto).trim()),
      safeToString(data.tenantName).trim(),
      safeToString(data.fathersName).trim(),
      safeToString(data.tenantMobile).trim(),
      safeToString(data.altMobile).trim(),
      safeToString(data.email).trim(),
      safeToString(data.aadhaarNo).trim(),
      safeToString(data.panNo).trim(),
      safeToString(data.occupation).trim(),
      safeToString(data.companyName).trim(),
      safeToString(data.aadhaarFront).trim(),
      safeToString(data.aadhaarBack).trim(),
      safeToString(data.pan).trim(),
      safeToString(data.agreement).trim(),
      safeToString(data.policeVerification).trim(),
      safeToString(data.otherDocuments).trim(),
      createDateOnlyForSheet(data.moveInDate || ''),
      createDateOnlyForSheet(data.rentStartDate || ''),
      createDateOnlyForSheet(data.agreementEndDate || ''),
      safeToString(data.rentDueDate).trim(),
      safeToString(data.additionalNotes).trim(),
      safeToNumber(data.monthlyRent),
      safeToNumber(data.securityDeposit),
      safeToNumber(data.maintenanceCharges),
      safeToNumber(data.parkingCharges),
      safeToNumber(data.waterCharges),
      safeToNumber(data.perUnitRate),
      safeToNumber(data.initialMeterReading),
      safeToString(data.initialMeterPhoto).trim(),
      safeToNumber(data.lateFee),
      safeToNumber(data.advanceRent),
      safeToString(data.noticePeriod).trim(),
      safeToString(data.meterNumber).trim(),
      safeToNumber(data.otherCharges),
      safeToNumber(data.discounts)
    ]);

    invalidateAllCaches();
    return { success: true, message: 'Unit added successfully.', unitId: unitId };
  } catch (e) {
    Logger.log('Error in addPropertyUnit: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function editPropertyUnit(unitId, data) {
  try {
    migratePropertySheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Units sheet empty.' };

    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 40).getValues();
    const index = _findRowIndex(rows, unitId, 0);
    if (index === -1) return { success: false, message: 'Unit not found.' };

    const rowNum = index + 2;
    sheet.getRange(rowNum, 3).setValue(safeToString(data.floorName || 'Ground Floor').trim());
    sheet.getRange(rowNum, 4).setValue(safeToString(data.name).trim());
    sheet.getRange(rowNum, 5).setValue(safeToString(data.usageType || 'Self Occupied').trim());
    sheet.getRange(rowNum, 6).setValue(convertDriveUrlToThumbnail(safeToString(data.tenantPhoto).trim()));
    sheet.getRange(rowNum, 7).setValue(safeToString(data.tenantName).trim());
    sheet.getRange(rowNum, 8).setValue(safeToString(data.fathersName).trim());
    sheet.getRange(rowNum, 9).setValue(safeToString(data.tenantMobile).trim());
    sheet.getRange(rowNum, 10).setValue(safeToString(data.altMobile).trim());
    sheet.getRange(rowNum, 11).setValue(safeToString(data.email).trim());
    sheet.getRange(rowNum, 12).setValue(safeToString(data.aadhaarNo).trim());
    sheet.getRange(rowNum, 13).setValue(safeToString(data.panNo).trim());
    sheet.getRange(rowNum, 14).setValue(safeToString(data.occupation).trim());
    sheet.getRange(rowNum, 15).setValue(safeToString(data.companyName).trim());
    sheet.getRange(rowNum, 16).setValue(safeToString(data.aadhaarFront).trim());
    sheet.getRange(rowNum, 17).setValue(safeToString(data.aadhaarBack).trim());
    sheet.getRange(rowNum, 18).setValue(safeToString(data.pan).trim());
    sheet.getRange(rowNum, 19).setValue(safeToString(data.agreement).trim());
    sheet.getRange(rowNum, 20).setValue(safeToString(data.policeVerification).trim());
    sheet.getRange(rowNum, 21).setValue(safeToString(data.otherDocuments).trim());
    sheet.getRange(rowNum, 22).setValue(createDateOnlyForSheet(data.moveInDate || ''));
    sheet.getRange(rowNum, 23).setValue(createDateOnlyForSheet(data.rentStartDate || ''));
    sheet.getRange(rowNum, 24).setValue(createDateOnlyForSheet(data.agreementEndDate || ''));
    sheet.getRange(rowNum, 25).setValue(safeToString(data.rentDueDate).trim());
    sheet.getRange(rowNum, 26).setValue(safeToString(data.additionalNotes).trim());
    sheet.getRange(rowNum, 27).setValue(safeToNumber(data.monthlyRent));
    sheet.getRange(rowNum, 28).setValue(safeToNumber(data.securityDeposit));
    sheet.getRange(rowNum, 29).setValue(safeToNumber(data.maintenanceCharges));
    sheet.getRange(rowNum, 30).setValue(safeToNumber(data.parkingCharges));
    sheet.getRange(rowNum, 31).setValue(safeToNumber(data.waterCharges));
    sheet.getRange(rowNum, 32).setValue(safeToNumber(data.perUnitRate));
    sheet.getRange(rowNum, 33).setValue(safeToNumber(data.initialMeterReading));
    sheet.getRange(rowNum, 34).setValue(safeToString(data.initialMeterPhoto).trim());
    sheet.getRange(rowNum, 35).setValue(safeToNumber(data.lateFee));
    sheet.getRange(rowNum, 36).setValue(safeToNumber(data.advanceRent));
    sheet.getRange(rowNum, 37).setValue(safeToString(data.noticePeriod).trim());
    sheet.getRange(rowNum, 38).setValue(safeToString(data.meterNumber).trim());
    sheet.getRange(rowNum, 39).setValue(safeToNumber(data.otherCharges));
    sheet.getRange(rowNum, 40).setValue(safeToNumber(data.discounts));

    invalidateAllCaches();
    return { success: true, message: 'Unit updated successfully.' };
  } catch (e) {
    Logger.log('Error in editPropertyUnit: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function deletePropertyUnit(unitId) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Units sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    const index = _findRowIndex(data, unitId, 0);
    if (index === -1) return { success: false, message: 'Unit not found.' };

    sheet.deleteRow(index + 2);
    invalidateAllCaches();
    return { success: true, message: 'Unit deleted successfully.' };
  } catch (e) {
    Logger.log('Error in deletePropertyUnit: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

// ========================================================================
//  RENT RECORDS CRUD
// ========================================================================

function normalizeBillingMonth(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, "Asia/Kolkata", "yyyy-MM");
  }
  const str = safeToString(val).trim();
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parts = str.split('-');
    return `${parts[0]}-${parts[1].padStart(2, '0')}`;
  }
  if (/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/.test(str)) {
    const parts = str.split(/[-/]/);
    const month = parts[1].padStart(2, '0');
    const year = parts[2];
    return `${year}-${month}`;
  }
  const d = parseDateOnly(str);
  if (d && !isNaN(d.getTime())) {
    return Utilities.formatDate(d, "Asia/Kolkata", "yyyy-MM");
  }
  return str;
}

const RENT_RECORDS_HEADERS = [
  'RecordID', 'UnitID', 'UnitName', 'TenantName', 'BillingMonth', 'Status',
  'HouseRent', 'WaterCharges', 'PrevMeterReading', 'CurrMeterReading', 'UnitsConsumed', 'ElectricityBill',
  'OtherCharges', 'LateFee', 'ExtraCharges', 'AdditionalMaintenance', 'Discounts',
  'PreviousDue', 'TotalAmount', 'PaidAmount', 'PendingDue',
  'TransactionID', 'MeterPhoto', 'Remarks',
  'WaterPrevReading', 'WaterCurrReading', 'WaterUnitsConsumed', 'WaterRate', 'WaterMeterPhoto'
];

/**
 * Ensures RentRecords has all 24 unified columns in clean logical order
 * (Unit/Tenant -> Month/Status -> Rent/Water -> Electricity -> Adjustments -> Dues/Totals -> Refs),
 * remapping existing rows by header name and backfilling from PropertyUnits, ElectricityReadings & Transactions.
 */
function _ensureUnifiedRentRecordsSheet(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.RENT_RECORDS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAMES.RENT_RECORDS);
    sheet.getRange(1, 1, 1, RENT_RECORDS_HEADERS.length).setValues([RENT_RECORDS_HEADERS]);
    sheet.getRange(1, 1, 1, RENT_RECORDS_HEADERS.length).setFontWeight('bold');
    return sheet;
  }

  const lastCol = Math.max(1, sheet.getLastColumn());
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => safeToString(h).trim());
  const isExactOrder = currentHeaders.length >= RENT_RECORDS_HEADERS.length &&
    RENT_RECORDS_HEADERS.every((h, idx) => currentHeaders[idx] === h);

  if (isExactOrder) {
    return sheet;
  }

  const lastRow = sheet.getLastRow();
  let oldRows = [];
  if (lastRow >= 2) {
    oldRows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  }

  const headerIndexMap = {};
  currentHeaders.forEach((h, idx) => {
    if (h) headerIndexMap[h] = idx;
  });

  // Update headers to clean 24-column layout
  sheet.getRange(1, 1, 1, RENT_RECORDS_HEADERS.length).setValues([RENT_RECORDS_HEADERS]);
  sheet.getRange(1, 1, 1, RENT_RECORDS_HEADERS.length).setFontWeight('bold');
  if (lastCol > RENT_RECORDS_HEADERS.length) {
    sheet.getRange(1, RENT_RECORDS_HEADERS.length + 1, Math.max(1, lastRow), lastCol - RENT_RECORDS_HEADERS.length).clearContent();
  }

  if (oldRows.length === 0) return sheet;

  // Backfill existing rows with UnitName, TenantName, ElectricityReadings, PaidAmount, PendingDue
  try {
    const unitMap = {};
    try {
      const uSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
      if (uSheet && uSheet.getLastRow() >= 2) {
        const uRows = uSheet.getRange(2, 1, uSheet.getLastRow() - 1, 10).getValues();
        uRows.forEach(ur => {
          const uid = safeToString(ur[0]).trim();
          if (uid) unitMap[uid] = { name: safeToString(ur[3]).trim(), tenantName: safeToString(ur[6]).trim() };
        });
      }
    } catch (e) {}

    const elecMap = {};
    try {
      const eSheet = ss.getSheetByName(SHEET_NAMES.ELECTRICITY_READINGS);
      if (eSheet && eSheet.getLastRow() >= 2) {
        const eRows = eSheet.getRange(2, 1, eSheet.getLastRow() - 1, 8).getValues();
        eRows.forEach(er => {
          const uid = safeToString(er[1]).trim();
          const bMonth = normalizeBillingMonth(er[2]);
          if (uid && bMonth) {
            elecMap[uid + '_' + bMonth] = {
              prev: safeToNumber(er[3]),
              curr: safeToNumber(er[4]),
              units: safeToNumber(er[5]),
              photo: safeToString(er[6]).trim(),
              bill: safeToNumber(er[7])
            };
          }
        });
      }
    } catch (e) {}

    const txMap = {};
    try {
      const tSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
      if (tSheet && tSheet.getLastRow() >= 2) {
        const tRows = tSheet.getRange(2, 1, tSheet.getLastRow() - 1, 6).getValues();
        tRows.forEach(tr => {
          const tid = safeToString(tr[0]).trim();
          if (tid) txMap[tid] = safeToNumber(tr[5]);
        });
      }
    } catch (e) {}

    const getOld = (row, colName, defaultVal) => {
      const idx = headerIndexMap[colName];
      return (idx !== undefined && row[idx] !== undefined && row[idx] !== '') ? row[idx] : defaultVal;
    };

    const updatedRows = oldRows.map(row => {
      const uid = safeToString(getOld(row, 'UnitID', '')).trim();
      const rawMonth = getOld(row, 'BillingMonth', '');
      const bMonth = normalizeBillingMonth(rawMonth);
      const uInfo = unitMap[uid] || { name: '', tenantName: '' };
      const eInfo = elecMap[uid + '_' + bMonth];

      const unitName = safeToString(getOld(row, 'UnitName', uInfo.name)).trim() || uInfo.name;
      const tenantName = safeToString(getOld(row, 'TenantName', uInfo.tenantName)).trim() || uInfo.tenantName;

      const prevReading = safeToNumber(getOld(row, 'PrevMeterReading', eInfo ? eInfo.prev : 0));
      const currReading = safeToNumber(getOld(row, 'CurrMeterReading', eInfo ? eInfo.curr : 0));
      const unitsConsumed = safeToNumber(getOld(row, 'UnitsConsumed', eInfo ? eInfo.units : 0));
      const elecBill = safeToNumber(getOld(row, 'ElectricityBill', eInfo ? eInfo.bill : 0));
      const meterPhoto = safeToString(getOld(row, 'MeterPhoto', eInfo ? eInfo.photo : '')).trim();

      const totalAmt = safeToNumber(getOld(row, 'TotalAmount', 0));
      const prevDue = safeToNumber(getOld(row, 'PreviousDue', 0));
      const txId = safeToString(getOld(row, 'TransactionID', '')).trim();
      const status = safeToString(getOld(row, 'Status', 'Draft')).trim();

      let paidAmt = safeToNumber(getOld(row, 'PaidAmount', 0));
      if (paidAmt === 0 && txId && txMap[txId] !== undefined) {
        paidAmt = txMap[txId];
      } else if (paidAmt === 0 && status === 'Paid') {
        paidAmt = totalAmt;
      }
      const pendingDue = Math.max(0, totalAmt - paidAmt);

      return [
        getOld(row, 'RecordID', ''),
        uid,
        unitName,
        tenantName,
        bMonth || rawMonth,
        status,
        safeToNumber(getOld(row, 'HouseRent', 0)),
        safeToNumber(getOld(row, 'WaterCharges', 0)),
        prevReading,
        currReading,
        unitsConsumed,
        elecBill,
        safeToNumber(getOld(row, 'OtherCharges', 0)),
        safeToNumber(getOld(row, 'LateFee', 0)),
        safeToNumber(getOld(row, 'ExtraCharges', 0)),
        safeToNumber(getOld(row, 'AdditionalMaintenance', 0)),
        safeToNumber(getOld(row, 'Discounts', 0)),
        prevDue,
        totalAmt,
        paidAmt,
        pendingDue,
        txId,
        meterPhoto,
        safeToString(getOld(row, 'Remarks', '')).trim(),
        safeToNumber(getOld(row, 'WaterPrevReading', 0)),
        safeToNumber(getOld(row, 'WaterCurrReading', 0)),
        safeToNumber(getOld(row, 'WaterUnitsConsumed', 0)),
        safeToNumber(getOld(row, 'WaterRate', 0)),
        safeToString(getOld(row, 'WaterMeterPhoto', '')).trim()
      ];
    });

    sheet.getRange(2, 1, updatedRows.length, RENT_RECORDS_HEADERS.length).setValues(updatedRows);
  } catch (migErr) {
    Logger.log('Error rearranging/backfilling RentRecords: ' + migErr.message);
  }

  return sheet;
}

/**
 * Builds a map of `${unitId}_${billingMonth}` -> { totalPaid, txIds[] }
 * by summing all Rental Income transactions for each unit & month.
 */
function _buildRentTxSummaryMap(ss, propUnits) {
  const summaryMap = {};
  try {
    const tSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!tSheet || tSheet.getLastRow() < 2) return summaryMap;

    const tRows = tSheet.getRange(2, 1, tSheet.getLastRow() - 1, 7).getValues();
    const units = propUnits || [];

    tRows.forEach(tr => {
      const tid = safeToString(tr[0]).trim();
      if (!tid) return;
      const type = safeToString(tr[3]).trim().toLowerCase();
      if (type !== 'income') return;
      const cat = safeToString(tr[4]).trim().toLowerCase();
      const desc = safeToString(tr[6]).trim();
      const descLower = desc.toLowerCase();
      if (!cat.includes('rent') && !descLower.includes('rent')) return;

      const bMonth = normalizeBillingMonth(tr[2]);
      if (!bMonth) return;

      let matchedUnit = null;
      const match = desc.match(/rent received for\s+([^(via\[]+)/i);
      if (match) {
        const extracted = match[1].trim().toLowerCase();
        matchedUnit = units.find(u => {
          const uName = (u.name || '').trim().toLowerCase();
          const fName = (u.floorName || '').trim().toLowerCase();
          return extracted === uName || (fName && extracted === fName);
        });
      }
      if (!matchedUnit) {
        for (let ui = 0; ui < units.length; ui++) {
          const u = units[ui];
          const uName = (u.name || '').trim().toLowerCase();
          const fName = (u.floorName || '').trim().toLowerCase();
          if (uName) {
            const escaped = uName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp('\\b' + escaped + '\\b', 'i').test(descLower)) {
              matchedUnit = u;
              break;
            }
          }
          if (fName && descLower.includes(fName)) {
            matchedUnit = u;
            break;
          }
        }
      }

      if (matchedUnit) {
        const key = matchedUnit.id + '_' + bMonth;
        if (!summaryMap[key]) summaryMap[key] = { totalPaid: 0, txIds: [] };
        summaryMap[key].totalPaid += safeToNumber(tr[5]);
        if (summaryMap[key].txIds.indexOf(tid) === -1) {
          summaryMap[key].txIds.push(tid);
        }
      }
    });
  } catch (e) {
    Logger.log('Error in _buildRentTxSummaryMap: ' + e.message);
  }
  return summaryMap;
}

/**
 * Reconciles RentRecords rows with multi-part Transactions & prior-month pending dues
 * so PaidAmount, PendingDue, PreviousDue, TotalAmount, TransactionID, and Status stay accurate.
 */
function _reconcileRentRecords(ss, sheet, propUnits) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const data = sheet.getRange(2, 1, lastRow - 1, RENT_RECORDS_HEADERS.length).getValues();
  const txSummaryMap = _buildRentTxSummaryMap(ss, propUnits);

  // Group row indices by unitId sorted chronologically
  const unitRowsMap = {};
  data.forEach((row, idx) => {
    if (!row[0]) return;
    const uid = safeToString(row[1]).trim();
    const bMonth = normalizeBillingMonth(row[4]);
    if (!uid || !bMonth) return;
    if (!unitRowsMap[uid]) unitRowsMap[uid] = [];
    unitRowsMap[uid].push({ idx: idx, bMonth: bMonth });
  });

  let anyChanged = false;

  Object.keys(unitRowsMap).forEach(uid => {
    const list = unitRowsMap[uid].sort((a, b) => a.bMonth.localeCompare(b.bMonth));
    let prevPending = 0;

    list.forEach(item => {
      const row = data[item.idx];
      const bMonth = item.bMonth;
      const key = uid + '_' + bMonth;
      const txSum = txSummaryMap[key];

      const houseRent = safeToNumber(row[6]);
      const water = safeToNumber(row[7]);
      const elec = safeToNumber(row[11]);
      const other = safeToNumber(row[12]) + safeToNumber(row[13]) + safeToNumber(row[14]) + safeToNumber(row[15]);
      const disc = safeToNumber(row[16]);
      const currentMonthCharges = Math.max(0, houseRent + water + elec + other - disc);

      let prevDue = safeToNumber(row[17]);
      let totalAmt = safeToNumber(row[18]);
      let paidAmt = safeToNumber(row[19]);
      let txIdStr = safeToString(row[21]).trim();
      let status = safeToString(row[5]).trim() || 'Draft';

      // Sync PreviousDue & TotalAmount with actual prior month's pending due
      if (Math.abs(prevDue - prevPending) > 0.01) {
        prevDue = prevPending;
        totalAmt = currentMonthCharges + prevDue;
        row[17] = prevDue;
        row[18] = totalAmt;
        anyChanged = true;
      } else if (totalAmt < currentMonthCharges + prevDue - 0.01) {
        totalAmt = currentMonthCharges + prevDue;
        row[18] = totalAmt;
        anyChanged = true;
      }

      // Sum all matching rent transactions for this unit & month
      if (txSum && txSum.totalPaid > 0) {
        if (Math.abs(paidAmt - txSum.totalPaid) > 0.01) {
          paidAmt = txSum.totalPaid;
          row[19] = paidAmt;
          anyChanged = true;
        }
        const joinedIds = txSum.txIds.join(', ');
        if (txIdStr !== joinedIds) {
          row[21] = joinedIds;
          anyChanged = true;
        }
      }

      const newPending = Math.max(0, totalAmt - paidAmt);
      if (Math.abs(safeToNumber(row[20]) - newPending) > 0.01) {
        row[20] = newPending;
        anyChanged = true;
      }

      if (paidAmt > 0) {
        const expectedStatus = newPending <= 0 ? 'Paid' : 'Partial';
        if (status !== expectedStatus) {
          row[5] = expectedStatus;
          anyChanged = true;
        }
      }

      prevPending = newPending;
    });
  });

  if (anyChanged) {
    sheet.getRange(2, 1, data.length, RENT_RECORDS_HEADERS.length).setValues(data);
  }
}

function getRentRecords() {
  try {
    return getCachedData('rentRecords_' + getActiveUserEmail(), function () {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const sheet = _ensureUnifiedRentRecordsSheet(ss);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const propUnits = getPropertyUnits();
      _reconcileRentRecords(ss, sheet, propUnits);

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(RENT_RECORDS_HEADERS.length, sheet.getLastColumn())).getValues();
      const unitRentMap = {};
      (propUnits || []).forEach(u => { unitRentMap[u.id] = safeToNumber(u.monthlyRent) || 0; });

      return data.filter(row => row[0] !== '').map(row => {
        const uId = safeToString(row[1]);
        let hRent = safeToNumber(row[6]);
        if (hRent === 0 && unitRentMap[uId]) {
          hRent = unitRentMap[uId];
        }
        const totalAmount = safeToNumber(row[18]);
        const paidAmount = safeToNumber(row[19]);
        const pendingDue = row[20] !== '' && row[20] !== undefined ? safeToNumber(row[20]) : Math.max(0, totalAmount - paidAmount);
        return {
          id: safeToString(row[0]),
          unitId: uId,
          unitName: safeToString(row[2]),
          tenantName: safeToString(row[3]),
          billingMonth: normalizeBillingMonth(row[4]),
          status: safeToString(row[5]),
          houseRent: hRent,
          waterCharges: safeToNumber(row[7]),
          prevMeterReading: safeToNumber(row[8]),
          currMeterReading: safeToNumber(row[9]),
          unitsConsumed: safeToNumber(row[10]),
          electricityBill: safeToNumber(row[11]),
          otherCharges: safeToNumber(row[12]),
          lateFee: safeToNumber(row[13]),
          extraCharges: safeToNumber(row[14]),
          additionalMaintenance: safeToNumber(row[15]),
          discounts: safeToNumber(row[16]),
          previousDue: safeToNumber(row[17]),
          totalAmount: totalAmount,
          paidAmount: paidAmount,
          pendingDue: pendingDue,
          transactionId: safeToString(row[21]),
          meterPhoto: safeToString(row[22]),
          remarks: safeToString(row[23]),
          waterPrevReading: safeToNumber(row[24]),
          waterCurrReading: safeToNumber(row[25]),
          waterUnitsConsumed: safeToNumber(row[26]),
          waterRate: safeToNumber(row[27]),
          waterMeterPhoto: safeToString(row[28])
        };
      });
    }, 120);
  } catch (e) {
    Logger.log('Error in getRentRecords: ' + e.message);
    return [];
  }
}

// ========================================================================
//  ELECTRICITY READINGS CRUD (Unified via RentRecords + Legacy Fallback)
// ========================================================================

function getElectricityReadings() {
  try {
    return getCachedData('electricityReadings_' + getActiveUserEmail(), function () {
      const readings = [];
      const seenKeys = new Set();

      // 1. Primary source: Unified RentRecords
      const rentRecs = getRentRecords();
      (rentRecs || []).forEach(r => {
        if (r.electricityBill > 0 || r.currMeterReading > 0 || r.unitsConsumed > 0 || r.meterPhoto) {
          const key = r.unitId + '_' + r.billingMonth;
          seenKeys.add(key);
          readings.push({
            id: 'ELEC-' + r.id,
            unitId: r.unitId,
            date: r.billingMonth ? (r.billingMonth + '-01') : '',
            previousReading: r.prevMeterReading || 0,
            currentReading: r.currMeterReading || 0,
            consumption: r.unitsConsumed || 0,
            imageLink: r.meterPhoto || '',
            billAmount: r.electricityBill || 0
          });
        }
      });

      // 2. Fallback: Legacy ElectricityReadings sheet for any historical rows not yet in RentRecords
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.ELECTRICITY_READINGS);
      if (sheet && sheet.getLastRow() >= 2) {
        const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
        data.filter(row => row[0] !== '').forEach(row => {
          const uId = safeToString(row[1]);
          const dateStr = parseAndSerializeDateOnly(row[2]);
          const bMonth = normalizeBillingMonth(row[2]);
          const key = uId + '_' + bMonth;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            readings.push({
              id: safeToString(row[0]),
              unitId: uId,
              date: dateStr,
              previousReading: safeToNumber(row[3]),
              currentReading: safeToNumber(row[4]),
              consumption: safeToNumber(row[5]),
              imageLink: safeToString(row[6]),
              billAmount: safeToNumber(row[7])
            });
          }
        });
      }

      return readings;
    }, 120);
  } catch (e) {
    Logger.log('Error in getElectricityReadings: ' + e.message);
    return [];
  }
}

function _saveRentRecord(data, status) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = _ensureUnifiedRentRecordsSheet(ss);

  const billingMonth = normalizeBillingMonth(data.date || new Date());

  let existingIndex = -1;
  let rows = [];
  const maxCols = Math.max(RENT_RECORDS_HEADERS.length, sheet.getLastColumn() || RENT_RECORDS_HEADERS.length);
  if (sheet.getLastRow() >= 2) {
    rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, maxCols).getValues();
    for (let i = 0; i < rows.length; i++) {
      const uId = safeToString(rows[i][1]).trim();
      const bMonth = normalizeBillingMonth(rows[i][4]);
      if (uId === safeToString(data.unitId).trim() && bMonth === billingMonth) {
        existingIndex = i;
        break;
      }
    }
  }

  const recordId = existingIndex !== -1 ? rows[existingIndex][0] : getNextSequentialId('RR');
  let houseRent = safeToNumber(data.houseRent) || 0;
  let elecCharges = data.elecCharges !== undefined ? safeToNumber(data.elecCharges) : (data.billAmount !== undefined ? safeToNumber(data.billAmount) : 0);
  let otherCharges = safeToNumber(data.otherCharges) || 0;
  let discounts = safeToNumber(data.discounts) || 0;
  let lateFee = safeToNumber(data.lateFee) || 0;
  let extraCharges = safeToNumber(data.extraCharges) || 0;
  let additionalMaintenance = safeToNumber(data.addMaint) || 0;
  let waterCharges = data.waterCharges !== undefined ? safeToNumber(data.waterCharges) : 0;
  let parkingCharges = safeToNumber(data.parkingCharges) || 0;
  let maintCharges = safeToNumber(data.maintenanceCharges) || 0;

  let prevMeterReading = data.previousReading !== undefined ? safeToNumber(data.previousReading) : 0;
  let currMeterReading = data.currentReading !== undefined ? safeToNumber(data.currentReading) : 0;
  let unitsConsumed = data.consumption !== undefined ? safeToNumber(data.consumption) : Math.max(0, currMeterReading - prevMeterReading);
  let meterPhoto = safeToString(data.imageLink).trim();
  let previousDue = data.previousDue !== undefined ? safeToNumber(data.previousDue) : 0;

  let waterPrevReading = data.waterPrevReading !== undefined ? safeToNumber(data.waterPrevReading) : 0;
  let waterCurrReading = data.waterCurrReading !== undefined ? safeToNumber(data.waterCurrReading) : 0;
  let waterUnitsConsumed = data.waterUnitsConsumed !== undefined ? safeToNumber(data.waterUnitsConsumed) : Math.max(0, waterCurrReading - waterPrevReading);
  let waterRate = data.waterRate !== undefined ? safeToNumber(data.waterRate) : 0;
  let waterMeterPhoto = safeToString(data.waterMeterPhoto).trim();

  if (existingIndex !== -1) {
    const ex = rows[existingIndex];
    if (houseRent === 0 && safeToNumber(ex[6]) > 0) houseRent = safeToNumber(ex[6]);
    if (data.waterCharges === undefined && ex[7] !== undefined && safeToNumber(ex[7]) > 0) waterCharges = safeToNumber(ex[7]);
    if (data.previousReading === undefined && safeToNumber(ex[8]) > 0) prevMeterReading = safeToNumber(ex[8]);
    if (data.currentReading === undefined && safeToNumber(ex[9]) > 0) currMeterReading = safeToNumber(ex[9]);
    if (data.consumption === undefined && data.currentReading === undefined && safeToNumber(ex[10]) > 0) unitsConsumed = safeToNumber(ex[10]);
    if (data.elecCharges === undefined && data.billAmount === undefined && safeToNumber(ex[11]) > 0) elecCharges = safeToNumber(ex[11]);

    if (otherCharges === 0 && safeToNumber(ex[12]) > 0) otherCharges = safeToNumber(ex[12]);
    if (lateFee === 0 && safeToNumber(ex[13]) > 0) lateFee = safeToNumber(ex[13]);
    if (extraCharges === 0 && safeToNumber(ex[14]) > 0) extraCharges = safeToNumber(ex[14]);
    if (additionalMaintenance === 0 && safeToNumber(ex[15]) > 0) additionalMaintenance = safeToNumber(ex[15]);
    if (discounts === 0 && safeToNumber(ex[16]) > 0) discounts = safeToNumber(ex[16]);

    if (data.previousDue === undefined && safeToNumber(ex[17]) > 0) previousDue = safeToNumber(ex[17]);
    if (!meterPhoto && ex[22]) meterPhoto = safeToString(ex[22]).trim();

    if (data.waterPrevReading === undefined && safeToNumber(ex[24]) > 0) waterPrevReading = safeToNumber(ex[24]);
    if (data.waterCurrReading === undefined && safeToNumber(ex[25]) > 0) waterCurrReading = safeToNumber(ex[25]);
    if (data.waterUnitsConsumed === undefined && data.waterCurrReading === undefined && safeToNumber(ex[26]) > 0) waterUnitsConsumed = safeToNumber(ex[26]);
    if (data.waterRate === undefined && safeToNumber(ex[27]) > 0) waterRate = safeToNumber(ex[27]);
    if (!waterMeterPhoto && ex[28]) waterMeterPhoto = safeToString(ex[28]).trim();
  }

  // Lookup UnitName, TenantName and fallback MonthlyRent from PropertyUnits
  let unitName = safeToString(data.unitName).trim();
  let tenantName = safeToString(data.tenantName).trim();
  try {
    const uSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
    if (uSheet && uSheet.getLastRow() >= 2) {
      const uRows = uSheet.getRange(2, 1, uSheet.getLastRow() - 1, Math.max(27, uSheet.getLastColumn())).getValues();
      for (let ui = 0; ui < uRows.length; ui++) {
        if (safeToString(uRows[ui][0]).trim() === safeToString(data.unitId).trim()) {
          if (!unitName) unitName = safeToString(uRows[ui][3]).trim();
          if (!tenantName) tenantName = safeToString(uRows[ui][6]).trim();
          if (houseRent === 0) houseRent = safeToNumber(uRows[ui][26]) || 0;
          break;
        }
      }
    }
  } catch (e) {}
  if (existingIndex !== -1) {
    if (!unitName && rows[existingIndex][2]) unitName = safeToString(rows[existingIndex][2]).trim();
    if (!tenantName && rows[existingIndex][3]) tenantName = safeToString(rows[existingIndex][3]).trim();
  }

  // Calculate total amount (including previousDue when provided)
  const currentMonthCharges = Math.max(0, houseRent + elecCharges + waterCharges + parkingCharges + maintCharges + otherCharges + lateFee + extraCharges + additionalMaintenance - discounts);
  const totalAmount = data.overallTotalDue !== undefined
    ? safeToNumber(data.overallTotalDue)
    : (data.totalRent !== undefined ? safeToNumber(data.totalRent) : (currentMonthCharges + previousDue));

  const remarks = safeToString(data.remarks).trim() || (existingIndex !== -1 ? safeToString(rows[existingIndex][23]).trim() : '');
  let transactionId = safeToString(data.transactionId).trim();
  let recordStatus = status;

  if (existingIndex !== -1) {
    const existingTxId = safeToString(rows[existingIndex][21]).trim();
    if (status === 'Draft' && rows[existingIndex][5]) {
      recordStatus = rows[existingIndex][5];
      transactionId = existingTxId;
    } else if (transactionId === '') {
      transactionId = existingTxId;
    } else if (existingTxId) {
      const idList = existingTxId.split(',').map(s => s.trim()).filter(Boolean);
      if (idList.indexOf(transactionId) === -1) idList.push(transactionId);
      transactionId = idList.join(', ');
    }
  }

  let paidAmount = existingIndex !== -1 ? safeToNumber(rows[existingIndex][19]) : 0;
  if (data.paidAmount !== undefined) {
    paidAmount = safeToNumber(data.paidAmount);
  } else if (data.receivedAmount !== undefined && data.receivedAmount !== '') {
    paidAmount = paidAmount + safeToNumber(data.receivedAmount);
  } else if (recordStatus === 'Paid' && paidAmount === 0) {
    paidAmount = totalAmount;
  }
  const pendingDue = data.pendingDue !== undefined ? Math.max(0, safeToNumber(data.pendingDue)) : Math.max(0, totalAmount - paidAmount);

  const newRow = [
    recordId,
    safeToString(data.unitId).trim(),
    unitName,
    tenantName,
    billingMonth,
    recordStatus,
    houseRent,
    waterCharges,
    prevMeterReading,
    currMeterReading,
    unitsConsumed,
    elecCharges,
    otherCharges,
    lateFee,
    extraCharges,
    additionalMaintenance,
    discounts,
    previousDue,
    totalAmount,
    paidAmount,
    pendingDue,
    transactionId,
    meterPhoto,
    remarks,
    waterPrevReading,
    waterCurrReading,
    waterUnitsConsumed,
    waterRate,
    waterMeterPhoto
  ];

  if (existingIndex !== -1) {
    sheet.getRange(existingIndex + 2, 1, 1, RENT_RECORDS_HEADERS.length).setValues([newRow]);
  } else {
    sheet.appendRow(newRow);
  }

  return {
    id: recordId,
    unitId: safeToString(data.unitId).trim(),
    billingMonth: billingMonth,
    status: recordStatus,
    houseRent: houseRent,
    otherCharges: otherCharges,
    discounts: discounts,
    lateFee: lateFee,
    extraCharges: extraCharges,
    additionalMaintenance: additionalMaintenance,
    totalAmount: totalAmount,
    remarks: remarks,
    transactionId: transactionId,
    waterCharges: waterCharges,
    unitName: unitName,
    tenantName: tenantName,
    prevMeterReading: prevMeterReading,
    currMeterReading: currMeterReading,
    unitsConsumed: unitsConsumed,
    electricityBill: elecCharges,
    meterPhoto: meterPhoto,
    previousDue: previousDue,
    paidAmount: paidAmount,
    pendingDue: pendingDue,
    waterPrevReading: waterPrevReading,
    waterCurrReading: waterCurrReading,
    waterUnitsConsumed: waterUnitsConsumed,
    waterRate: waterRate,
    waterMeterPhoto: waterMeterPhoto
  };
}

function addElectricityReading(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAMES.ELECTRICITY_READINGS);
    
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAMES.ELECTRICITY_READINGS);
      const headers = ['ReadingID', 'UnitID', 'Date', 'PreviousReading', 'CurrentReading', 'Consumption', 'ImageLink', 'BillAmount'];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }

    const billingMonth = normalizeBillingMonth(data.date || new Date());

    // Check if an electricity reading already exists for this unit and month
    let existingIndex = -1;
    let rows = [];
    if (sheet.getLastRow() >= 2) {
      rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
      for (let i = 0; i < rows.length; i++) {
        const uId = safeToString(rows[i][1]).trim();
        const rMonth = normalizeBillingMonth(rows[i][2]);
        if (uId === safeToString(data.unitId).trim() && rMonth === billingMonth) {
          existingIndex = i;
          break;
        }
      }
    }

    const readingId = existingIndex !== -1 ? rows[existingIndex][0] : getNextSequentialId('ELEC');
    const prevReading = safeToNumber(data.previousReading) || 0;
    const currReading = safeToNumber(data.currentReading) || 0;
    const consumption = Math.max(0, currReading - prevReading);
    const perUnitRate = safeToNumber(data.perUnitRate) || 0;
    const billAmount = consumption * perUnitRate;
    const imageLink = safeToString(data.imageLink).trim();
    const readingDate = createDateOnlyForSheet(data.date || new Date());

    const readingRow = [
      readingId,
      safeToString(data.unitId).trim(),
      readingDate,
      prevReading,
      currReading,
      consumption,
      imageLink,
      billAmount
    ];

    if (existingIndex !== -1) {
      sheet.getRange(existingIndex + 2, 1, 1, 8).setValues([readingRow]);
    } else {
      sheet.appendRow(readingRow);
    }

    // Persist perUnitRate to property unit if entered
    if (perUnitRate > 0) {
      try {
        const uSheet = ss.getSheetByName(SHEET_NAMES.PROPERTY_UNITS);
        if (uSheet && uSheet.getLastRow() >= 2) {
          const uRows = uSheet.getRange(2, 1, uSheet.getLastRow() - 1, 1).getValues();
          for (let ui = 0; ui < uRows.length; ui++) {
            if (safeToString(uRows[ui][0]).trim() === safeToString(data.unitId).trim()) {
              uSheet.getRange(ui + 2, 32).setValue(perUnitRate);
              break;
            }
          }
        }
      } catch (uErr) {}
    }

    data.elecCharges = billAmount;
    data.billAmount = billAmount;
    data.consumption = consumption;
    if (data.totalRent === undefined) {
      data.totalRent = Math.max(0, (safeToNumber(data.houseRent) || 0) + billAmount + (safeToNumber(data.waterCharges) || 0) + (safeToNumber(data.parkingCharges) || 0) + (safeToNumber(data.maintenanceCharges) || 0) + (safeToNumber(data.otherCharges) || 0) + (safeToNumber(data.lateFee) || 0) + (safeToNumber(data.extraCharges) || 0) + (safeToNumber(data.addMaint) || 0) - (safeToNumber(data.discounts) || 0) + (safeToNumber(data.previousDue) || 0));
    }

    const savedRecord = _saveRentRecord(data, 'Draft');

    invalidateAllCaches();

    const savedReading = {
      id: readingId,
      unitId: safeToString(data.unitId).trim(),
      date: parseAndSerializeDateOnly(readingDate),
      previousReading: prevReading,
      currentReading: currReading,
      consumption: consumption,
      imageLink: imageLink,
      billAmount: billAmount
    };

    return { 
      success: true, 
      message: 'Reading and charges saved successfully.', 
      billAmount: billAmount, 
      consumption: consumption,
      savedRecord: savedRecord,
      savedReading: savedReading
    };
  } catch (e) {
    Logger.log('Error in addElectricityReading: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function addRentAndElectricity(data) {
  try {
    migratePropertySheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // 1. Add Electricity Reading (only if meter reading changed or bill/image recorded)
    if (data.currentReading > data.previousReading || data.elecCharges > 0 || (data.imageLink && safeToString(data.imageLink).trim() !== '')) {
      let elecSheet = ss.getSheetByName(SHEET_NAMES.ELECTRICITY_READINGS);
      if (!elecSheet) {
        elecSheet = ss.insertSheet(SHEET_NAMES.ELECTRICITY_READINGS);
        const headers = ['ReadingID', 'UnitID', 'Date', 'PreviousReading', 'CurrentReading', 'Consumption', 'ImageLink', 'BillAmount'];
        elecSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        elecSheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      }

      // Check if this exact reading already exists (avoid duplicates when rent modal pre-fills latest reading)
      let isDuplicate = false;
      if (elecSheet.getLastRow() >= 2) {
        const existingData = elecSheet.getRange(2, 1, elecSheet.getLastRow() - 1, 8).getValues();
        for (let i = existingData.length - 1; i >= 0; i--) {
          if (safeToString(existingData[i][1]).trim() === safeToString(data.unitId).trim() &&
              safeToNumber(existingData[i][3]) === safeToNumber(data.previousReading) &&
              safeToNumber(existingData[i][4]) === safeToNumber(data.currentReading)) {
            isDuplicate = true;
            break;
          }
        }
      }

      if (!isDuplicate) {
        const readingId = getNextSequentialId('ELEC');
        const consumption = data.currentReading - data.previousReading;
        
        elecSheet.appendRow([
          readingId,
          safeToString(data.unitId).trim(),
          createDateOnlyForSheet(data.date),
          data.previousReading,
          data.currentReading,
          consumption,
          safeToString(data.imageLink).trim(),
          data.elecCharges
        ]);
      }
    }

    // 2. Add Rent Transaction
    const paymentAmount = (data.receivedAmount !== undefined && data.receivedAmount !== '') ? safeToNumber(data.receivedAmount) : safeToNumber(data.totalRent);
    if (data.totalRent > 0 && data.accountId) {
      const propUnits = getPropertyUnits();
      const unit = propUnits.find(u => u.id === data.unitId);
      let description = `Rent received for ${unit ? unit.name : data.unitId}`;
      if (data.elecCharges > 0) description += ` (Elec: ₹${data.elecCharges})`;
      if (data.waterCharges > 0) description += ` (Water: ₹${data.waterCharges})`;
      if (data.parkingCharges > 0) description += ` (Parking: ₹${data.parkingCharges})`;
      if (data.maintenanceCharges > 0) description += ` (Maint: ₹${data.maintenanceCharges})`;
      if (data.addMaint > 0) description += ` (Add. Maint: ₹${data.addMaint})`;
      if (data.lateFee > 0) description += ` (Late Fee: ₹${data.lateFee})`;
      if (data.extraCharges > 0) description += ` (Extra: ₹${data.extraCharges})`;
      if (data.otherCharges > 0) description += ` (Other: ₹${data.otherCharges})`;
      if (data.discounts > 0) description += ` (Discount: -₹${data.discounts})`;
      if (data.paymentMode) description += ` via ${data.paymentMode}`;
      if (data.txnRef) description += ` [Ref: ${data.txnRef}]`;
      if (data.remarks) description += ` [Remarks: ${data.remarks}]`;

      const txData = {
        accountId: data.accountId,
        date: data.date,
        type: 'Income',
        category: 'Rental Income',
        amount: paymentAmount,
        description: description,
        clientToken: data.clientToken
      };
      
      const txResult = addTransaction(txData);
      if (!txResult.success) {
        return { success: false, message: 'Electricity saved, but Rent failed: ' + txResult.message };
      }
      
      // Save Transaction ID into the Rent Record
      data.transactionId = txResult.transactionId;
    }

    const finalStatus = data.rentStatus || ((paymentAmount >= safeToNumber(data.overallTotalDue || data.totalRent) && safeToNumber(data.totalRent) > 0) ? 'Paid' : 'Partial');
    _saveRentRecord(data, finalStatus);
    
    invalidateAllCaches();
    return { success: true, message: 'Rent and Electricity collected successfully!' };
    
  } catch (e) {
    Logger.log('Error in addRentAndElectricity: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

/**
 * Returns rent payment status for each property unit in the current month.
 * Used by notification bar and property card to show "Received" status and disable rent button.
 * @returns {Object} Map of unitName -> {paid, amount, date}
 */
function getRentPaidStatus() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!txSheet || txSheet.getLastRow() < 2) return {};

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const txData = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 7).getValues();
    const paidStatus = {};

    txData.forEach(function(row) {
      const type = safeToString(row[3]).trim();
      const category = safeToString(row[4]).trim();
      const amount = safeToNumber(row[5]);
      const desc = safeToString(row[6]).trim();
      const txDate = parseDateOnly(row[2]);

      // Make matching case-insensitive and robust
      if (type.toLowerCase() === 'income' && category.toLowerCase().includes('rent')) {
        // Find if this transaction is in the current month (or if we can extract unit)
        // Check if description starts with "Rent received for" or contains unit name
        if (txDate && txDate.getMonth() === currentMonth && txDate.getFullYear() === currentYear) {
          
          let unitName = '';
          if (desc.toLowerCase().startsWith('rent received for')) {
            unitName = desc.substring(17).trim(); // length of 'rent received for'
            unitName = unitName.split(' (')[0]; 
            unitName = unitName.split(' via ')[0]; 
            unitName = unitName.split(' [')[0]; 
            unitName = unitName.trim();
          } else {
             const match = desc.match(/Rent received for\s+([^(via\[]+)/i);
             if (match) {
               unitName = match[1].trim();
             }
          }

          if (unitName) {
            if (!paidStatus[unitName]) {
              paidStatus[unitName] = {
                paid: true,
                amount: 0,
                date: parseAndSerializeDateOnly(txDate)
              };
            }
            paidStatus[unitName].amount += amount;
          }
        }
      }
    });

    return paidStatus;
  } catch (e) {
    Logger.log('Error in getRentPaidStatus: ' + e.message);
    return {};
  }
}

function getAllRentTransactions() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
    if (!txSheet || txSheet.getLastRow() < 2) return [];

    const txData = txSheet.getRange(2, 1, txSheet.getLastRow() - 1, 7).getValues();
    const rentTxns = [];

    txData.forEach(function(row) {
      const type = safeToString(row[3]).trim();
      const category = safeToString(row[4]).trim();
      const desc = safeToString(row[6]).trim();
      
      const isRent = (type.toLowerCase() === 'income') && (category.toLowerCase().includes('rent') || desc.toLowerCase().includes('rent received'));

      if (isRent) {
        rentTxns.push({
          id: safeToString(row[0]),
          accountId: safeToString(row[1]),
          date: parseAndSerializeDateOnly(row[2]),
          type: type,
          category: category,
          amount: safeToNumber(row[5]),
          description: desc
        });
      }
    });

    return rentTxns;
  } catch (e) {
    Logger.log('Error in getAllRentTransactions: ' + e.message);
    return [];
  }
}

function editBudget(budgetId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.BUDGETS);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Budgets sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    const index = _findRowIndex(data, budgetId, 0);
    if (index === -1) return { success: false, message: 'Budget not found.' };

    const rowNum = index + 2;
    sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.category).trim());
    sheet.getRange(rowNum, 3).setValue(safeToNumber(updatedData.monthlyLimit));
    sheet.getRange(rowNum, 4).setValue(safeToString(updatedData.month).trim());
    sheet.getRange(rowNum, 8).setValue(updatedData.rolloverEnabled || false);

    invalidateAllCaches();
    return { success: true, message: 'Budget updated successfully.' };
  } catch (e) {
    Logger.log('Error in editBudget: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function editLoan(loanId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.LOANS);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Loans sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 12).getValues();
    const index = _findRowIndex(data, loanId, 0);
    if (index === -1) return { success: false, message: 'Loan not found.' };

    const rowNum = index + 2;
    const oldPrincipal = safeToNumber(data[index][3]);
    const oldRemaining = safeToNumber(data[index][8]);
    const newPrincipal = safeToNumber(updatedData.principal);
    
    sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.name).trim());
    sheet.getRange(rowNum, 3).setValue(safeToString(updatedData.linkedAccountId).trim());
    sheet.getRange(rowNum, 4).setValue(newPrincipal);
    sheet.getRange(rowNum, 5).setValue(safeToNumber(updatedData.interestRate));
    sheet.getRange(rowNum, 6).setValue(safeToNumber(updatedData.tenure));
    
    let emiAmount = safeToNumber(updatedData.emiAmount);
    if ((emiAmount === 0 || isNaN(emiAmount)) && newPrincipal > 0 && safeToNumber(updatedData.interestRate) > 0 && safeToNumber(updatedData.tenure) > 0) {
      emiAmount = _calculateEMI(newPrincipal, safeToNumber(updatedData.interestRate), safeToNumber(updatedData.tenure));
    }
    sheet.getRange(rowNum, 7).setValue(Math.round(emiAmount * 100) / 100);
    sheet.getRange(rowNum, 8).setValue(createDateOnlyForSheet(updatedData.startDate || new Date()));
    
    if (updatedData.remainingBalance !== undefined && updatedData.remainingBalance !== '' && !isNaN(Number(updatedData.remainingBalance))) {
      sheet.getRange(rowNum, 9).setValue(safeToNumber(updatedData.remainingBalance));
    } else if (newPrincipal !== oldPrincipal) {
      const difference = newPrincipal - oldPrincipal;
      sheet.getRange(rowNum, 9).setValue(Math.max(0, oldRemaining + difference));
    }

    if (updatedData.status) {
      sheet.getRange(rowNum, 12).setValue(safeToString(updatedData.status));
    }

    invalidateAllCaches();
    return { success: true, message: 'Loan updated successfully.' };
  } catch (e) {
    Logger.log('Error in editLoan: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}



function editAdvance(advanceId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.ADVANCES);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, error: 'Advances sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
    const index = _findRowIndex(data, advanceId, 0);
    if (index === -1) return { success: false, error: 'Advance not found.' };

    const rowNum = index + 2;
    const oldInitial = safeToNumber(data[index][3]);
    const oldOutstanding = safeToNumber(data[index][4]);
    const newInitial = safeToNumber(updatedData.initialAmount);

    sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.personName).trim());
    sheet.getRange(rowNum, 3).setValue(safeToString(updatedData.type).trim());
    sheet.getRange(rowNum, 4).setValue(newInitial);
    
    if (newInitial !== oldInitial) {
      const diff = newInitial - oldInitial;
      sheet.getRange(rowNum, 5).setValue(Math.max(0, oldOutstanding + diff));
    }
    
    sheet.getRange(rowNum, 6).setValue(createDateOnlyForSheet(updatedData.startDate || new Date()));
    sheet.getRange(rowNum, 7).setValue(updatedData.dueDate ? createDateOnlyForSheet(updatedData.dueDate) : '');
    sheet.getRange(rowNum, 8).setValue(safeToString(updatedData.linkedAccountId));
    if (updatedData.status) {
      sheet.getRange(rowNum, 9).setValue(safeToString(updatedData.status));
    }
    sheet.getRange(rowNum, 10).setValue(safeToString(updatedData.notes || '').trim());

    invalidateAllCaches();
    return { success: true, message: 'Advance updated successfully.' };
  } catch (e) {
    Logger.log('Error in editAdvance: ' + e.message);
    return { success: false, error: 'Error: ' + e.message };
  }
}

function editInvestment(investmentId, updatedData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.INVESTMENTS);
    if (!sheet || sheet.getLastRow() < 2) return { success: false, message: 'Investments sheet empty.' };

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
    const index = _findRowIndex(data, investmentId, 0);
    if (index === -1) return { success: false, message: 'Investment not found.' };

    const rowNum = index + 2;
    const invested = safeToNumber(updatedData.InvestedAmount);
    const current = safeToNumber(updatedData.CurrentValue);
    const pl = current - invested;

    sheet.getRange(rowNum, 2).setValue(safeToString(updatedData.Name).trim());
    sheet.getRange(rowNum, 3).setValue(safeToString(updatedData.InvestmentType).trim());
    sheet.getRange(rowNum, 4).setValue(invested);
    sheet.getRange(rowNum, 5).setValue(current);
    sheet.getRange(rowNum, 6).setValue(pl);
    if (updatedData.Notes !== undefined) {
      sheet.getRange(rowNum, 8).setValue(safeToString(updatedData.Notes).trim());
    }
    if (updatedData.LinkedAccountID !== undefined) {
      sheet.getRange(rowNum, 9).setValue(safeToString(updatedData.LinkedAccountID).trim());
    }

    invalidateAllCaches();
    return { success: true, message: 'Investment updated successfully.' };
  } catch (e) {
    Logger.log('Error in editInvestment: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}


function exportAllSheetsAsJson() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetsData = {};
    const email = getActiveUserEmail();

    for (const key in SHEET_NAMES) {
      const name = SHEET_NAMES[key];
      const sheet = ss.getSheetByName(name);
      if (!sheet) continue;

      const lastRow = sheet.getLastRow();
      if (lastRow < 2) {
        sheetsData[name] = [];
        continue;
      }

      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
      
      const records = [];
      rows.forEach(function(row) {
        const obj = {};
        let isUserRow = false;
        headers.forEach(function(hdr, idx) {
          obj[hdr] = row[idx];
          if (hdr === 'UserEmail' && row[idx] === email) {
            isUserRow = true;
          }
        });
        if (headers.indexOf('UserEmail') === -1 || isUserRow) {
          records.push(obj);
        }
      });
      sheetsData[name] = records;
    }

    return { success: true, data: sheetsData };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function restoreAllSheetsFromJson(sheetsData) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const email = getActiveUserEmail();

    for (const name in sheetsData) {
      const sheet = ss.getSheetByName(name);
      if (!sheet) continue;

      const lastRow = sheet.getLastRow();
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      
      const otherUsersRows = [];
      if (lastRow >= 2) {
        const emailIdx = headers.indexOf('UserEmail');
        const allRows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
        
        allRows.forEach(function(row) {
          if (emailIdx !== -1 && row[emailIdx] !== email) {
            otherUsersRows.push(row);
          }
        });
      }

      if (lastRow >= 2) {
        sheet.deleteRows(2, lastRow - 1);
      }

      if (otherUsersRows.length > 0) {
        sheet.getRange(2, 1, otherUsersRows.length, headers.length).setValues(otherUsersRows);
      }

      const restoredRecords = sheetsData[name] || [];
      const newRows = [];
      
      restoredRecords.forEach(function(record) {
        const row = new Array(headers.length).fill('');
        headers.forEach(function(hdr, idx) {
          if (hdr === 'UserEmail') {
            row[idx] = email;
          } else if (record[hdr] !== undefined) {
            row[idx] = record[hdr];
          }
        });
        newRows.push(row);
      });

      if (newRows.length > 0) {
        const startRow = sheet.getLastRow() + 1;
        sheet.getRange(startRow, 1, newRows.length, headers.length).setValues(newRows);
      }
    }

    invalidateAllCaches();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}


/**
 * Daily CRON job function to check and send email alerts for upcoming dues.
 * User should set up a Time-driven trigger to run this function daily.
 */
function checkAndSendAlerts() {
  try {
    const userEmail = getActiveUserEmail();
    if (!userEmail) return;

    let alerts = [];
    const tz = Session.getScriptTimeZone() || "Asia/Kolkata";
    const now = new Date();
    
    const twoDaysFromNow = new Date();
    twoDaysFromNow.setDate(now.getDate() + 2);
    const targetDateStr = Utilities.formatDate(twoDaysFromNow, tz, "yyyy-MM-dd");

    // 1. Check Active Loans (EMIs)
    const loans = getLoans();
    loans.forEach(function(loan) {
      if (loan.status === 'Active' && loan.emiAmount > 0) {
        if (loan.nextDueDate) {
          const due = parseDateOnly(loan.nextDueDate);
          if (due) {
            if (Utilities.formatDate(due, tz, "yyyy-MM-dd") === targetDateStr) {
               alerts.push('Loan EMI Due: ' + loan.name + ' for ₹' + loan.emiAmount + ' is due on ' + Utilities.formatDate(due, tz, "dd MMM yyyy") + '.');
            }
          }
        }
      }
    });

    // 2. Check Recurring Transactions
    const recurring = getRecurringTransactions();
    recurring.forEach(function(rec) {
      if (rec.status === 'Active') {
        const nextDue = parseDateOnly(rec.nextDueDate);
        if (nextDue) {
          if (Utilities.formatDate(nextDue, tz, "yyyy-MM-dd") === targetDateStr) {
            const label = 'Recurring Bill/SIP';
            alerts.push(label + ' Due: ' + (rec.description || rec.category) + ' for ₹' + rec.amount + ' is due on ' + Utilities.formatDate(nextDue, tz, "dd MMM yyyy") + '.');
          }
        }
      }
    });

    // Send Email if there are alerts
    if (alerts.length > 0) {
      const subject = "SmartDash: Upcoming Payment Reminders";
      let body = "Hello,\n\nHere are your upcoming payment reminders for the next 2 days:\n\n";
      alerts.forEach(function(a) { body += "- " + a + "\n"; });
      body += "\n\nPlease ensure your linked accounts have sufficient balance.\n\nBest Regards,\nSmartDash Finance Tracker";
      
      MailApp.sendEmail(userEmail, subject, body);
      Logger.log("Alert email sent to " + userEmail);
    }
  } catch (e) {
    Logger.log("Error in checkAndSendAlerts: " + e.message);
  }
}

/**
 * Periodically cleans up old duplicate submission tokens to prevent quota issues.
 */
function cleanupDuplicateTokens() {
  try {
    const scriptProps = PropertiesService.getScriptProperties();
    const allProps = scriptProps.getProperties();
    const now = Date.now();
    const expiryMs = 24 * 60 * 60 * 1000; // 24 hours

    let deleteCount = 0;
    for (let key in allProps) {
      if (key.match(/^\d{13}[a-z0-9]+$/)) {
        const timestamp = parseInt(key.substring(0, 13), 10);
        if (now - timestamp > expiryMs) {
          scriptProps.deleteProperty(key);
          deleteCount++;
        }
      }
    }
    if (deleteCount > 0) {
      Logger.log('Cleaned up ' + deleteCount + ' expired transaction tokens.');
    }
  } catch (e) {
    Logger.log('Error cleaning up tokens: ' + e.message);
  }
}

/**
 * Generates a dynamic net worth history grouped by day, week, month, or year.
 * Extrapolates backwards from current net worth using transaction history.
 */
function getNetWorthHistoryFiltered(startDateStr, endDateStr, groupBy, currentNetWorth) {
  try {
    groupBy = groupBy || 'month';
    const now = new Date();
    
    let start, end;
    if (groupBy === 'day') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
      end = endDateStr ? parseDateOnly(endDateStr) : now;
    } else if (groupBy === 'week') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
      end = endDateStr ? parseDateOnly(endDateStr) : now;
    } else if (groupBy === 'year') {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear() - 5, 0, 1);
      end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), 11, 31);
    } else {
      start = startDateStr ? parseDateOnly(startDateStr) : new Date(now.getFullYear(), now.getMonth() - 5, 1);
      end = endDateStr ? parseDateOnly(endDateStr) : new Date(now.getFullYear(), now.getMonth() + 1, 0);
    }
    
    const tz = Session.getScriptTimeZone();
    const periods = [];
    const tempDate = new Date(start.getTime());

    while (tempDate <= end) {
      let key, label;
      if (groupBy === 'day') {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM-dd');
        label = Utilities.formatDate(tempDate, tz, 'dd MMM');
        tempDate.setDate(tempDate.getDate() + 1);
      } else if (groupBy === 'week') {
        const day = tempDate.getDay();
        const diff = tempDate.getDate() - day + (day === 0 ? -6 : 1);
        const mon = new Date(tempDate.setDate(diff));
        key = Utilities.formatDate(mon, tz, 'yyyy-MM-dd');
        label = 'Wk ' + Utilities.formatDate(mon, tz, 'dd MMM');
        tempDate.setDate(tempDate.getDate() + 7);
      } else if (groupBy === 'year') {
        key = Utilities.formatDate(tempDate, tz, 'yyyy');
        label = key;
        tempDate.setFullYear(tempDate.getFullYear() + 1);
        tempDate.setMonth(0); tempDate.setDate(1);
      } else {
        key = Utilities.formatDate(tempDate, tz, 'yyyy-MM');
        label = Utilities.formatDate(tempDate, tz, 'MMM-yy');
        tempDate.setMonth(tempDate.getMonth() + 1);
        tempDate.setDate(1);
      }
      
      // Store end of period date for extrapolation
      const periodEndDate = new Date(tempDate.getTime());
      periodEndDate.setDate(periodEndDate.getDate() - 1); 
      
      periods.push({ key: key, date: label, netWorth: 0, periodEndDate: periodEndDate });
    }
    
    // Sort descending (latest first)
    periods.reverse();
    
    // Fetch transactions to extrapolate backwards
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSACTIONS);
    const data = (sheet && sheet.getLastRow() >= 2) ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues() : [];
    
    // Calculate cumulative changes starting from today going backwards
    let runningNetWorth = currentNetWorth;
    
    // Ensure data is sorted by date descending for backward calculation (or we can just calculate total change per period)
    const txByDate = {};
    data.forEach(function(row) {
      if (!row[0]) return;
      const txDate = parseDateOnly(row[2]);
      if (!txDate) return;
      const amount = safeToNumber(row[5]);
      const type = safeToString(row[3]);
      
      let change = 0;
      if (type === 'Income') change = amount;
      else if (type === 'Expense') change = -amount;
      else return; // Ignore transfers for net worth changes unless it affects an external account
      
      const k = Utilities.formatDate(txDate, tz, 'yyyy-MM-dd');
      txByDate[k] = (txByDate[k] || 0) + change;
    });
    
    // Assign running net worth to each period
    // A simpler way: we just use the historical Net Worth snapshots if grouping is month, 
    // but the user wants dynamic extrapolation. Let's just use the period change.
    
    // Start from today and move backward, subtracting income and adding expense to find past net worth.
    const today = new Date();
    today.setHours(0,0,0,0);
    
    let currentDate = new Date(today.getTime());
    let currentNW = currentNetWorth;
    const dailyNW = {};
    
    // We only need to go back up to start date
    while(currentDate >= start) {
      const k = Utilities.formatDate(currentDate, tz, 'yyyy-MM-dd');
      dailyNW[k] = currentNW;
      // To get yesterday's net worth, subtract today's net change
      const todayChange = txByDate[k] || 0;
      currentNW -= todayChange; 
      currentDate.setDate(currentDate.getDate() - 1);
    }
    
    // Now map it to periods
    periods.forEach(function(p) {
      // Find the last day of this period that is <= today
      let searchDate = new Date(p.periodEndDate.getTime());
      if (searchDate > today) searchDate = new Date(today.getTime());
      
      const k = Utilities.formatDate(searchDate, tz, 'yyyy-MM-dd');
      p.netWorth = dailyNW[k] || currentNW; // if older than our calculation, use oldest known
      
      // IMPORTANT: Delete the Date object to avoid RPC serialization errors which return null to client
      delete p.periodEndDate;
    });
    
    return periods;
  } catch(e) {
    Logger.log("Error in getNetWorthHistoryFiltered: " + e.message);
    return [];
  }
}

// ========================================================================
//  MANUAL REMINDERS (CALENDAR)
// ========================================================================

function getManualReminders() {
  try {
    return getCachedData('manualReminders', function () {
      const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
      if (!sheet || sheet.getLastRow() < 2) return [];

      const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
      return data
        .filter(function (row) { return row[0] !== '' && row[0] !== null; })
        .map(function (row) {
          return {
            id: safeToString(row[0]),
            title: safeToString(row[1]),
            date: parseAndSerializeDateOnly(row[2]),
            time: safeToString(row[3]),
            repeat: safeToString(row[4]) || 'None',
            remindBeforeDays: safeToNumber(row[5]),
            notes: safeToString(row[6]),
            status: safeToString(row[7]) || 'Pending',
            createdAt: row[8] ? parseAndSerializeDateOnly(row[8]) : null,
            userEmail: safeToString(row[9])
          };
        }).reverse();
    }, 120);
  } catch (e) {
    Logger.log('Error in getManualReminders: ' + e.message);
    return [];
  }
}

function addManualReminder(data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAMES.MANUAL_REMINDERS);
      const headers = ['ReminderId', 'Title', 'Date', 'Time', 'Repeat', 'RemindBeforeDays', 'Notes', 'Status', 'Timestamp', 'UserEmail'];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    }

    const reminderId = getNextSequentialId('REM');
    const dueDate = data.date ? createDateOnlyForSheet(data.date) : createDateOnlyForSheet(new Date());

    sheet.appendRow([
      reminderId,
      safeToString(data.title),
      dueDate,
      safeToString(data.time || ''),
      safeToString(data.repeat || 'None'),
      safeToNumber(data.remindBeforeDays || 0),
      safeToString(data.notes || ''),
      'Pending',
      new Date(),
      getActiveUserEmail()
    ]);

    invalidateAllCaches();
    return { success: true, message: 'Reminder added successfully.' };
  } catch (e) {
    Logger.log('Error adding reminder: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function editManualReminder(id, data) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
    if (!sheet) return { success: false, message: 'Sheet empty.' };
    
    const data = sheet.getDataRange().getValues();
    if (data.length === 0) return { success: false, message: 'Sheet empty.' };

    const index = _findRowIndex(data, id, 0);
    if (index === -1) return { success: false, message: 'Reminder not found.' };

    const rowNum = index + 1;
    sheet.getRange(rowNum, 2).setValue(safeToString(data.title));
    sheet.getRange(rowNum, 3).setValue(createDateOnlyForSheet(data.date));
    sheet.getRange(rowNum, 4).setValue(safeToString(data.time || ''));
    sheet.getRange(rowNum, 5).setValue(safeToString(data.repeat || 'None'));
    sheet.getRange(rowNum, 6).setValue(safeToNumber(data.remindBeforeDays || 0));
    sheet.getRange(rowNum, 7).setValue(safeToString(data.notes || ''));
    
    if (data.status) {
      sheet.getRange(rowNum, 8).setValue(safeToString(data.status));
    }

    invalidateAllCaches();
    return { success: true, message: 'Reminder updated successfully.' };
  } catch (e) {
    Logger.log('Error editing reminder: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

function deleteManualReminder(id) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
    if (!sheet) return { success: false, message: 'Sheet empty.' };

    const data = sheet.getDataRange().getValues();
    if (data.length === 0) return { success: false, message: 'Sheet empty.' };

    const index = _findRowIndex(data, id, 0);
    if (index === -1) return { success: false, message: 'Reminder not found.' };

    sheet.deleteRow(index + 1);
    invalidateAllCaches();
    return { success: true, message: 'Reminder deleted.' };
  } catch (e) {
    return { success: false, message: 'Error deleting reminder: ' + e.message };
  }
}

function markReminderStatus(id, newStatus) {
  try {
    const list = getManualReminders();
    const rec = list.find(function(r) { return r.id === id; });
    if (!rec) return { success: false, message: 'Reminder not found.' };

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAMES.MANUAL_REMINDERS);
    const data = sheet.getDataRange().getValues();
    const index = _findRowIndex(data, id, 0);
    const rowNum = index + 1;

    if (newStatus === 'Completed') {
      if (rec.repeat !== 'None') {
        // Calculate next due date
        const currentDueDate = parseDateOnly(rec.date) || new Date();
        const nextDate = new Date(currentDueDate);
        
        if (rec.repeat === 'Daily') nextDate.setDate(nextDate.getDate() + 1);
        else if (rec.repeat === 'Weekly') nextDate.setDate(nextDate.getDate() + 7);
        else if (rec.repeat === 'Monthly') nextDate.setMonth(nextDate.getMonth() + 1);
        else if (rec.repeat === 'Quarterly') nextDate.setMonth(nextDate.getMonth() + 3);
        else if (rec.repeat === 'Yearly') nextDate.setFullYear(nextDate.getFullYear() + 1);
        
        sheet.getRange(rowNum, 3).setValue(createDateOnlyForSheet(nextDate));
        sheet.getRange(rowNum, 8).setValue('Pending'); // stays pending but with new date
      } else {
        sheet.getRange(rowNum, 8).setValue('Completed');
      }
    } else {
      sheet.getRange(rowNum, 8).setValue(newStatus);
    }

    invalidateAllCaches();
    return { success: true, message: 'Reminder updated successfully.' };
  } catch (e) {
    Logger.log('Error marking reminder: ' + e.message);
    return { success: false, message: 'Error: ' + e.message };
  }
}

// ========================================================================
//  API & GATEWAYS SETTINGS (WhatsApp Official/Unofficial, SMS, UPI)
// ========================================================================

function _getDefaultGatewaySettings() {
  const props = PropertiesService.getScriptProperties();
  return {
    whatsapp: {
      mode: 'unofficial', // 'unofficial' | 'official' | 'web'
      baseUrl: (props.getProperty('WA_API_BASE_URL') || 'https://wa-personal-api.onrender.com').replace(/\/+$/, ''),
      apiKey: props.getProperty('WA_API_KEY') || '',
      phoneId: props.getProperty('WA_API_PHONE_ID') || '',
      officialBaseUrl: 'https://graph.facebook.com/v19.0',
      officialPhoneNumberId: '',
      officialAccessToken: ''
    },
    sms: {
      enabled: false,
      provider: 'custom', // 'custom' | 'fast2sms' | 'msg91' | 'twilio'
      apiUrl: '',
      apiKey: '',
      senderId: ''
    },
    upi: {
      upiId: '',
      payeeName: '',
      gatewayProvider: 'upi_link', // 'upi_link' | 'razorpay' | 'cashfree' | 'custom'
      gatewayKeyId: '',
      gatewaySecret: ''
    }
  };
}

function getGatewaySettings() {
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty('SMARTDASH_GATEWAY_SETTINGS');
    const defaults = _getDefaultGatewaySettings();
    if (!raw) return { success: true, settings: defaults };
    const saved = JSON.parse(raw);
    return {
      success: true,
      settings: {
        whatsapp: Object.assign({}, defaults.whatsapp, saved.whatsapp || {}),
        sms: Object.assign({}, defaults.sms, saved.sms || {}),
        upi: Object.assign({}, defaults.upi, saved.upi || {})
      }
    };
  } catch (e) {
    Logger.log('Error in getGatewaySettings: ' + e.message);
    return { success: false, settings: _getDefaultGatewaySettings(), message: e.message };
  }
}

function saveGatewaySettings(settings) {
  try {
    const props = PropertiesService.getScriptProperties();
    const defaults = _getDefaultGatewaySettings();
    const merged = {
      whatsapp: Object.assign({}, defaults.whatsapp, (settings && settings.whatsapp) || {}),
      sms: Object.assign({}, defaults.sms, (settings && settings.sms) || {}),
      upi: Object.assign({}, defaults.upi, (settings && settings.upi) || {})
    };
    merged.whatsapp.baseUrl = safeToString(merged.whatsapp.baseUrl).trim().replace(/\/+$/, '');
    merged.whatsapp.apiKey = safeToString(merged.whatsapp.apiKey).trim();
    merged.whatsapp.phoneId = safeToString(merged.whatsapp.phoneId).trim();

    props.setProperty('SMARTDASH_GATEWAY_SETTINGS', JSON.stringify(merged));
    if (merged.whatsapp.baseUrl) props.setProperty('WA_API_BASE_URL', merged.whatsapp.baseUrl);
    if (merged.whatsapp.apiKey) props.setProperty('WA_API_KEY', merged.whatsapp.apiKey);
    props.setProperty('WA_API_PHONE_ID', merged.whatsapp.phoneId);

    return { success: true, message: 'API & Gateway settings saved!', settings: merged };
  } catch (e) {
    Logger.log('Error in saveGatewaySettings: ' + e.message);
    return { success: false, message: 'Error saving settings: ' + e.message };
  }
}

function _getWhatsAppApiConfig() {
  const res = getGatewaySettings();
  return (res && res.settings && res.settings.whatsapp) ? res.settings.whatsapp : _getDefaultGatewaySettings().whatsapp;
}

function _normalizeWhatsAppPhone(phone) {
  const digits = safeToString(phone).replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? ('91' + digits) : digits;
}

function getWhatsAppApiStatus(overrideCfg) {
  try {
    const cfg = overrideCfg ? Object.assign({}, _getWhatsAppApiConfig(), overrideCfg) : _getWhatsAppApiConfig();
    if (cfg.mode === 'web') {
      return { success: true, mode: 'web', data: { connected: true, status: 'web' } };
    }
    if (cfg.mode === 'official') {
      if (!cfg.officialPhoneNumberId || !cfg.officialAccessToken) {
        return { success: false, message: 'Official Cloud API Phone Number ID & Access Token required.' };
      }
      const base = (cfg.officialBaseUrl || 'https://graph.facebook.com/v19.0').replace(/\/+$/, '');
      const res = UrlFetchApp.fetch(base + '/' + encodeURIComponent(cfg.officialPhoneNumberId), {
        method: 'get',
        headers: { 'Authorization': 'Bearer ' + cfg.officialAccessToken },
        muteHttpExceptions: true
      });
      const code = res.getResponseCode();
      let parsed = {};
      try { parsed = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
      return { success: code >= 200 && code < 300, statusCode: code, data: Object.assign({ connected: code >= 200 && code < 300 }, parsed) };
    }

    // Unofficial / Personal API
    const baseUrl = (cfg.baseUrl || '').replace(/\/+$/, '');
    if (!baseUrl) return { success: false, message: 'WhatsApp API Base URL not configured.' };
    const headers = { 'x-api-key': cfg.apiKey || '' };
    let statusUrl = baseUrl + '/api/v1/status';
    if (cfg.phoneId) {
      headers['x-phone-id'] = cfg.phoneId;
      statusUrl += '?phoneId=' + encodeURIComponent(cfg.phoneId);
    }

    const res = UrlFetchApp.fetch(statusUrl, {
      method: 'get',
      headers: headers,
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    const text = res.getContentText() || '{}';
    let parsed = {};
    try { parsed = JSON.parse(text); } catch (e) { parsed = { raw: text }; }
    const ok = code >= 200 && code < 300;
    return { success: ok, statusCode: code, data: parsed };
  } catch (e) {
    Logger.log('Error in getWhatsAppApiStatus: ' + e.message);
    return { success: false, message: e.message };
  }
}

function sendWhatsAppApiMessage(to, message, mediaUrl, overrideCfg, fileName) {
  try {
    const cleanPhone = _normalizeWhatsAppPhone(to);
    if (!cleanPhone || cleanPhone.length < 10) {
      return { success: false, message: 'Invalid WhatsApp phone number.' };
    }
    const msgText = safeToString(message).trim();
    if (!msgText && !mediaUrl) {
      return { success: false, message: 'Message cannot be empty.' };
    }

    const cfg = overrideCfg ? Object.assign({}, _getWhatsAppApiConfig(), overrideCfg) : _getWhatsAppApiConfig();

    // 1. Official WhatsApp Cloud API (Meta Graph API)
    if (cfg.mode === 'official') {
      if (!cfg.officialPhoneNumberId || !cfg.officialAccessToken) {
        return { success: false, message: 'Configure Official Phone Number ID & Access Token in Settings > API & Gateways.' };
      }
      const base = (cfg.officialBaseUrl || 'https://graph.facebook.com/v19.0').replace(/\/+$/, '');
      const url = base + '/' + encodeURIComponent(cfg.officialPhoneNumberId) + '/messages';
      const isPdfMedia = mediaUrl && (/\.pdf($|\?)/i.test(mediaUrl) || /\.pdf$/i.test(fileName || ''));
      const payload = mediaUrl
        ? (isPdfMedia
            ? {
                messaging_product: 'whatsapp',
                to: cleanPhone,
                type: 'document',
                document: { link: safeToString(mediaUrl).trim(), caption: msgText, filename: fileName || 'Rent_Receipt.pdf' }
              }
            : {
                messaging_product: 'whatsapp',
                to: cleanPhone,
                type: 'image',
                image: { link: safeToString(mediaUrl).trim(), caption: msgText }
              })
        : {
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'text',
            text: { body: msgText }
          };

      const res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'Authorization': 'Bearer ' + cfg.officialAccessToken },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      const code = res.getResponseCode();
      let parsed = {};
      try { parsed = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
      if (code >= 200 && code < 300) {
        return { success: true, message: 'Sent via Official WhatsApp Cloud API!', data: parsed };
      }
      return { success: false, message: (parsed.error && parsed.error.message) || ('HTTP ' + code), statusCode: code, data: parsed };
    }

    // 2. Unofficial / Personal WhatsApp API
    const baseUrl = (cfg.baseUrl || '').replace(/\/+$/, '');
    if (!baseUrl) {
      return { success: false, message: 'WhatsApp API Base URL not configured. Check Settings > API & Gateways.' };
    }
    const hasMedia = safeToString(mediaUrl).trim() !== '';
    const endpoint = hasMedia ? '/api/v1/messages/send-media' : '/api/v1/messages/send';
    const payload = hasMedia
      ? { to: cleanPhone, mediaUrl: safeToString(mediaUrl).trim(), caption: msgText }
      : { to: cleanPhone, message: msgText };
    if (hasMedia && fileName) {
      payload.fileName = fileName;
      payload.filename = fileName;
    }

    const headers = { 'x-api-key': cfg.apiKey || '' };
    if (cfg.phoneId) {
      payload.phoneId = cfg.phoneId;
      headers['x-phone-id'] = cfg.phoneId;
    }

    const res = UrlFetchApp.fetch(baseUrl + endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });

    const code = res.getResponseCode();
    const text = res.getContentText() || '{}';
    let parsed = {};
    try { parsed = JSON.parse(text); } catch (e) { parsed = { raw: text }; }

    if (code >= 200 && code < 300 && parsed.success !== false) {
      return { success: true, message: 'WhatsApp message sent via API!', data: parsed };
    }
    const errMsg = parsed.error || parsed.message || ('API returned HTTP ' + code);
    return { success: false, message: errMsg, statusCode: code, data: parsed };
  } catch (e) {
    Logger.log('Error in sendWhatsAppApiMessage: ' + e.message);
    return { success: false, message: 'WhatsApp API error: ' + e.message };
  }
}

function sendSmsApiMessage(to, message) {
  try {
    const cleanPhone = _normalizeWhatsAppPhone(to);
    if (!cleanPhone || cleanPhone.length < 10) {
      return { success: false, message: 'Invalid phone number for SMS.' };
    }
    const msgText = safeToString(message).trim();
    if (!msgText) return { success: false, message: 'SMS message cannot be empty.' };

    const gwRes = getGatewaySettings();
    const sms = (gwRes && gwRes.settings && gwRes.settings.sms) ? gwRes.settings.sms : {};
    if (!sms.enabled || !sms.apiUrl) {
      return { success: false, message: 'SMS Gateway is disabled or URL not configured in Settings.' };
    }

    const res = UrlFetchApp.fetch(sms.apiUrl, {
      method: 'post',
      contentType: 'application/json',
      headers: sms.apiKey ? { 'authorization': sms.apiKey, 'x-api-key': sms.apiKey } : {},
      payload: JSON.stringify({
        to: cleanPhone,
        message: msgText,
        sender_id: sms.senderId || '',
        provider: sms.provider || 'custom'
      }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    let parsed = {};
    try { parsed = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
    if (code >= 200 && code < 300) {
      return { success: true, message: 'SMS sent successfully!', data: parsed };
    }
    return { success: false, message: parsed.message || parsed.error || ('SMS API HTTP ' + code), data: parsed };
  } catch (e) {
    Logger.log('Error in sendSmsApiMessage: ' + e.message);
    return { success: false, message: 'SMS API error: ' + e.message };
  }
}
