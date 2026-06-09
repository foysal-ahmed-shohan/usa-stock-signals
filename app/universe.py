"""The watchlist of US stocks the dashboard tracks.

Kept as a curated list of large/popular tickers so the app stays fast and
reliable on free data. Extend TICKERS to track more symbols.
"""

# symbol -> display name
TICKERS = {
    "AAPL": "Apple",
    "MSFT": "Microsoft",
    "GOOGL": "Alphabet (Google)",
    "AMZN": "Amazon",
    "NVDA": "NVIDIA",
    "META": "Meta Platforms",
    "TSLA": "Tesla",
    "AMD": "Advanced Micro Devices",
    "NFLX": "Netflix",
    "INTC": "Intel",
    "JPM": "JPMorgan Chase",
    "BAC": "Bank of America",
    "WMT": "Walmart",
    "DIS": "Disney",
    "KO": "Coca-Cola",
    "PEP": "PepsiCo",
    "NKE": "Nike",
    "MCD": "McDonald's",
    "BA": "Boeing",
    "XOM": "Exxon Mobil",
    "CVX": "Chevron",
    "PFE": "Pfizer",
    "JNJ": "Johnson & Johnson",
    "UNH": "UnitedHealth",
    "V": "Visa",
    "MA": "Mastercard",
    "PYPL": "PayPal",
    "ADBE": "Adobe",
    "CRM": "Salesforce",
    "ORCL": "Oracle",
    "CSCO": "Cisco",
    "QCOM": "Qualcomm",
    "AVGO": "Broadcom",
    "COST": "Costco",
    "HD": "Home Depot",
    "T": "AT&T",
    "VZ": "Verizon",
    "SBUX": "Starbucks",
    "UBER": "Uber",
    "COIN": "Coinbase",
    "PLTR": "Palantir",
    "SHOP": "Shopify",
    "ABNB": "Airbnb",
    "GE": "General Electric",
}

SYMBOLS = list(TICKERS.keys())
