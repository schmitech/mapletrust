"""Static reference data for the synthetic dataset. All entities are fictional.

Telephone numbers use the 555-01XX range reserved for fictional use, email
addresses use reserved domains (example.com / mapletrust.example), and street
addresses are invented.
"""

FIRST_NAMES = [
    "Alex", "Priya", "Liam", "Chloé", "Noah", "Amara", "Ethan", "Sofia", "Mateo", "Hannah",
    "Owen", "Mei", "Lucas", "Aisha", "Gabriel", "Isla", "Nathan", "Zara", "Julien", "Maya",
    "Kai", "Emma", "Rohan", "Léa", "Samuel", "Nadia", "Benjamin", "Yuki", "Elias", "Grace",
    "Daniel", "Fatima", "Thomas", "Ingrid", "Marcus", "Olivia", "Hugo", "Anika", "Victor", "Clara",
    "Felix", "Imani", "Arjun", "Sienna", "Theo", "Leila", "Oscar", "Naomi", "Adrian", "Ruby",
]
LAST_NAMES = [
    "Morgan", "Shah", "Tremblay", "Gagnon", "Okafor", "Bennett", "Lindqvist", "Nakamura", "Fraser", "Delorme",
    "Whitford", "Chen", "Bouchard", "Mensah", "Kowalski", "Haldane", "Ferreira", "Pelletier", "Iyer", "MacLeod",
    "Ashby", "Rousseau", "Varga", "Desjardins-Holt", "Abernathy", "Kaur", "Lachance", "Sorensen", "Achebe", "Moreau",
    "Thibault", "Ostrowski", "Calloway", "Yamada", "Brennan", "Duchesne", "Halvorsen", "Quinlan", "Beaulieu", "Adeyemi",
    "Strand", "Morrissette", "Petrov", "Wainwright", "Garnier", "Oyelaran", "Fairbanks", "Leclerc", "Novak", "Harrow",
]

STREET_NAMES = [
    "Maple Ridge Avenue", "Birchwood Crescent", "Harbourview Road", "Cedar Hollow Lane", "Northgate Drive",
    "Willow Bend Court", "Lakeshore Terrace", "Pinecrest Boulevard", "Aspen Grove Way", "Riverbend Street",
    "Juniper Heights", "Elmstead Place", "Foxglove Circle", "Granite Point Road", "Hemlock Trail",
]

# (city, province, postal prefix letters)
CITIES = [
    ("Toronto", "ON", "M"), ("Ottawa", "ON", "K"), ("Hamilton", "ON", "L"), ("London", "ON", "N"),
    ("Montréal", "QC", "H"), ("Québec", "QC", "G"), ("Vancouver", "BC", "V"), ("Victoria", "BC", "V"),
    ("Calgary", "AB", "T"), ("Edmonton", "AB", "T"), ("Winnipeg", "MB", "R"), ("Saskatoon", "SK", "S"),
    ("Halifax", "NS", "B"), ("Moncton", "NB", "E"), ("St. John's", "NL", "A"), ("Charlottetown", "PE", "C"),
]

EMPLOYERS = [
    "Northwind Logistics", "Borealis Health Network", "Cedarline Engineering", "Harbourlight Media",
    "Granite Peak Software", "Prairie Grain Cooperative", "Silverbirch School Board", "Tidewater Shipping",
    "Lumen Analytics", "Riverstone Manufacturing", "Aurora Public Library", "Summit Outdoor Supply",
]

MERCHANTS = {
    "Groceries": ["Greenfield Grocers", "Bayview Market", "Harvest Table Foods", "Northern Fresh Market", "Corner Pantry"],
    "Dining": ["Lakeside Bistro", "Timberline Café", "Prairie Smokehouse", "Harbour Noodle Bar", "Juniper Bakehouse"],
    "Transportation": ["Metro Transit Pass", "QuickFuel Station", "Northline Rideshare", "City Parking Authority"],
    "Shopping": ["Cedar & Pine Outfitters", "Brightside Electronics", "Northern Home Goods", "Pageturner Books"],
    "Entertainment": ["Aurora Cinemas", "StreamBox Subscription", "Summit Climbing Gym", "Lantern Theatre"],
    "Health": ["Wellness Pharmacy", "Riverside Dental Clinic", "Clearview Optometry"],
    "Travel": ["Skyward Air", "Harbourfront Hotel", "Coastline Rail", "Rocky Ridge Lodge"],
}

# Category -> (min, max) purchase amount in dollars
AMOUNT_RANGES = {
    "Groceries": (18, 210),
    "Dining": (9, 95),
    "Transportation": (3.5, 85),
    "Shopping": (15, 320),
    "Entertainment": (8, 75),
    "Health": (12, 260),
    "Travel": (120, 900),
}

PAYEES = [
    ("Borealis Hydro", "Utilities", 10),
    ("Lakeshore Natural Gas", "Utilities", 12),
    ("Harbourview Water Utility", "Utilities", 9),
    ("Maplewave Wireless", "Telecommunications", 10),
    ("TrueNorth Fibre Internet", "Telecommunications", 12),
    ("Prairie Line Telecom", "Telecommunications", 10),
    ("Summit Home Insurance", "Insurance", 11),
    ("Evergreen Auto Insurance", "Insurance", 11),
    ("Polaris Life Assurance", "Insurance", 12),
    ("Cedar Valley Property Tax", "Government", 15),
    ("Riverside Municipal Services", "Government", 14),
    ("Northern Student Loan Centre", "Loans", 9),
    ("Granite Auto Finance", "Loans", 12),
    ("Oakridge Property Management", "Housing", 8),
    ("Bluewater Condominium Corp.", "Housing", 8),
    ("Aurora Fitness Clubs", "Memberships", 10),
    ("Pageturner Book Club", "Memberships", 8),
    ("Brightpath Daycare", "Childcare", 9),
    ("Silverline Security Monitoring", "Home Services", 10),
    ("Fernwood Lawn & Snow", "Home Services", 8),
    ("Coastal Heating Oil", "Utilities", 10),
    ("Lantern Streaming Services", "Entertainment", 12),
    ("Northstar Credit Union Visa", "Credit Cards", 16),
    ("Kestrel Retail Card", "Credit Cards", 16),
    ("Tidewater Waste Collection", "Utilities", 9),
]

BILL_RANGES = {
    "Utilities": (45, 190),
    "Telecommunications": (55, 140),
    "Insurance": (80, 260),
    "Government": (150, 420),
    "Loans": (180, 520),
    "Housing": (900, 2100),
    "Memberships": (25, 85),
    "Childcare": (450, 1100),
    "Home Services": (35, 120),
    "Entertainment": (12, 30),
    "Credit Cards": (50, 400),
}

BRANCHES = [
    ("10012", "King & Bay Financial Centre", "100 Wellstead Street West", "Toronto", "ON", "M5H 2Y4"),
    ("10045", "Liberty Village", "62 Foundry Lane", "Toronto", "ON", "M6K 3P1"),
    ("10078", "Byward Market", "215 Merchant Row", "Ottawa", "ON", "K1N 5W2"),
    ("10103", "Hamilton Mountain", "1440 Upper Escarpment Road", "Hamilton", "ON", "L9A 4H7"),
    ("10137", "Richmond Row", "590 Thameside Avenue", "London", "ON", "N6A 3K9"),
    ("20015", "Plateau Mont-Royal", "4120 rue des Érables", "Montréal", "QC", "H2J 2L6"),
    ("20048", "Vieux-Québec", "38 côte de la Citadelle", "Québec", "QC", "G1R 3Z5"),
    ("30021", "Gastown", "301 Waterfront Mews", "Vancouver", "BC", "V6B 1A9"),
    ("30054", "Inner Harbour", "77 Causeway Quay", "Victoria", "BC", "V8W 1N3"),
    ("40019", "Beltline", "1022 Stampede Trail SW", "Calgary", "AB", "T2R 0B5"),
    ("40052", "Whyte Avenue", "8215 Riverlot Road NW", "Edmonton", "AB", "T6E 1Z8"),
    ("50027", "The Forks", "25 Confluence Way", "Winnipeg", "MB", "R3C 4T3"),
    ("50061", "Broadway", "720 Prairie Lily Street", "Saskatoon", "SK", "S7N 1B6"),
    ("60033", "Spring Garden", "5640 Citadel Hill Road", "Halifax", "NS", "B3J 1G2"),
    ("60066", "Main Street", "910 Tidal Bore Avenue", "Moncton", "NB", "E1C 1H4"),
    ("70011", "Water Street", "155 Signal Hill Terrace", "St. John's", "NL", "A1C 1B8"),
    ("70044", "Queen Street", "82 Confederation Lane", "Charlottetown", "PE", "C1A 4B1"),
]

BRANCH_SERVICES = [
    ["Personal banking", "Mortgage specialists", "Safety deposit boxes", "24/7 ATM"],
    ["Personal banking", "Small business advice", "24/7 ATM", "Foreign exchange"],
    ["Personal banking", "Financial planning", "24/7 ATM"],
    ["Personal banking", "Mortgage specialists", "Newcomer banking", "24/7 ATM"],
]

PRODUCTS = [
    ("everyday-chequing", "chequing", "Everyday Chequing",
     "Unlimited debit transactions and free bill payments for everyday spending.",
     ["Unlimited transactions", "Free online bill payments", "Monthly fee waived with $3,000 minimum balance",
      "Mobile cheque deposit"], "16.95", None, None),
    ("essentials-chequing", "chequing", "Essentials Chequing",
     "A low-cost account with 15 monthly transactions for lighter banking needs.",
     ["15 transactions per month", "Free online bill payments", "No minimum balance"], "4.95", None, None),
    ("student-chequing", "chequing", "Student Chequing",
     "No monthly fee for full-time students, with unlimited transactions.",
     ["No monthly fee while studying", "Unlimited transactions", "Free paper statements"], "0.00", None, None),
    ("high-interest-savings", "savings", "High Interest Savings",
     "Grow your savings with a competitive variable rate and no monthly fee.",
     ["Interest calculated daily, paid monthly", "No minimum balance", "Free transfers to chequing"],
     "0.00", "2.85", "Annual interest rate"),
    ("tax-free-savings", "savings", "Tax-Free Savings Account",
     "Earn interest on your savings without paying tax on the growth.",
     ["Tax-free growth", "Flexible withdrawals", "Eligible for automatic contributions"],
     "0.00", "3.10", "Annual interest rate"),
    ("cashback-card", "credit", "MapleTrust Cashback Card",
     "Earn cash back on groceries, gas and recurring bills.",
     ["3% on groceries", "2% on gas and transit", "1% on everything else", "No annual fee"],
     "0.00", "20.99", "Purchase interest rate"),
    ("travel-rewards-card", "credit", "MapleTrust Travel Rewards Card",
     "Collect points on every purchase and redeem toward flights and hotels.",
     ["2 points per dollar on travel", "Travel medical insurance", "Airport lounge passes"],
     "10.00", "20.99", "Purchase interest rate"),
    ("fixed-5yr-mortgage", "mortgage", "5-Year Fixed Rate Mortgage",
     "Predictable payments for five years with prepayment privileges of up to 20% annually.",
     ["Rate held for 120 days", "Up to 20% annual prepayment", "Portable to a new home"],
     None, "4.79", "Posted annual rate"),
    ("variable-mortgage", "mortgage", "5-Year Variable Rate Mortgage",
     "A rate that moves with the MapleTrust prime rate, with the option to lock in at any time.",
     ["Lock into a fixed rate anytime", "Up to 20% annual prepayment", "Flexible payment frequency"],
     None, "5.25", "Posted annual rate"),
    ("gic-1yr", "investing", "1-Year Guaranteed Investment Certificate",
     "Guaranteed return with your principal protected.",
     ["Minimum investment $500", "Principal protected", "Eligible for registered plans"],
     None, "3.65", "Annual interest rate"),
]

FAQS = [
    ("Online banking", "How do I reset my online banking password?",
     "Sign in and open Profile → Security to change your password. If you cannot sign in, contact a branch "
     "or call our support centre. For your security, we will never ask for your password by email or phone."),
    ("Online banking", "How long does my online banking session last?",
     "For your security, customer sessions end after 15 minutes of inactivity and after a maximum of 8 hours."),
    ("Online banking", "Why was my account temporarily locked?",
     "After several unsuccessful sign-in attempts, access is paused for 15 minutes to protect your account."),
    ("Transfers", "Are transfers between my own accounts instant?",
     "Yes. Transfers between your MapleTrust chequing, savings and credit card accounts are processed immediately."),
    ("Transfers", "Is there a limit on transfers?",
     "A single transfer between your own accounts may be up to $100,000.00, subject to available funds."),
    ("Bill payments", "When will my scheduled bill payment be sent?",
     "Scheduled payments are processed on the selected date. Make sure funds are available in the source account."),
    ("Bill payments", "Can I cancel a scheduled payment?",
     "Yes. Open Payments → Scheduled and cancel any payment that has not yet been processed."),
    ("Statements", "Where can I find my monthly statements?",
     "Statements are available under Documents. You can preview them online or download a PDF copy."),
    ("Accounts", "How do I export my transactions?",
     "Open an account and choose Export CSV. The export respects the date range and filters you have applied."),
    ("Mortgages", "How is my mortgage payment calculated?",
     "Fixed-rate mortgage interest in Canada is compounded semi-annually. Our calculator applies this convention "
     "and includes mortgage default insurance when the down payment is below 20%."),
    ("Security", "How does MapleTrust protect my information?",
     "We use encrypted connections, secure password hashing, automatic session expiry and continuous monitoring "
     "of account activity."),
    ("General", "Is this a real bank?",
     "No. MapleTrust Financial is a fictional institution used as a demonstration environment. All data is synthetic."),
]

TICKET_TEMPLATES = [
    ("Account inquiry", "Question about my savings interest rate",
     "Could you confirm how interest is calculated on my High Interest Savings account?",
     "Interest is calculated daily on the closing balance and paid monthly. Let us know if you have other questions."),
    ("Transfers & payments", "Scheduled payment did not appear",
     "I scheduled a hydro payment for last week but I don't see it in my history.",
     "Thanks for reaching out. We've reviewed the payment and it was processed on the scheduled date."),
    ("Online banking access", "Unable to sign in on my tablet",
     "I keep getting an error when signing in from my tablet, but my laptop works fine.",
     "Please clear your browser cache and ensure cookies are enabled. Let us know if the issue continues."),
    ("Cards", "Requesting a credit limit review",
     "I'd like to request a review of the limit on my Cashback card.",
     "We've received your request. A credit specialist will contact you within three business days."),
    ("Statements & documents", "Need a copy of an older statement",
     "Can I get a statement from earlier this year for a rental application?",
     "Statements are available in the Documents section. We've attached instructions for filtering by year."),
    ("Fraud & security", "Unrecognized sign-in notification",
     "I received a sign-in notification that I don't remember. Should I be concerned?",
     "We recommend changing your password from Profile → Security. Our team has reviewed the sign-in."),
    ("Other", "Updating my mailing address",
     "I've moved recently. Is updating my address online enough?",
     "Yes, updating your address in Profile is sufficient. Statements will be sent to the new address."),
]

NOTIFICATION_TEMPLATES = [
    ("account", "Your monthly statement is ready", "Your {month} statement for {account} is available in Documents."),
    ("account", "Deposit received", "A deposit of {amount} was credited to {account}."),
    ("payment", "Upcoming scheduled payment", "A payment of {amount} to {payee} is scheduled for {date}."),
    ("security", "Security reminder", "MapleTrust will never ask for your password or one-time codes by email or phone."),
    ("service", "Scheduled maintenance", "Online banking maintenance is planned for Sunday between 2:00 and 4:00 a.m. ET."),
    ("account", "Low balance alert", "The balance of {account} fell below $500.00."),
    ("transfer", "Transfer completed", "Your transfer of {amount} to {account} was completed."),
]
