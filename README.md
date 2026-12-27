# Circuit Atlas

A two-tab screener for 36 Indian electronics companies listed on the National Stock Exchange.

## Latest completed quarter

Both tabs open on Q2 FY27. Results for the quarter ended 30 September 2026 are compared with the quarter ended 30 June 2026. The default sample contains one observation for each of the 36 stocks. Selecting the earlier quarter also updates prices, market capitalisation, earnings, growth, ownership, the chart and the CSV. [Both quarters](https://harsh-github007.github.io/indian-electronics/?view=analysis&quarter=all) is an explicit option in the analysis.

Quarter-end valuation uses the quarter’s closing price and the results released later for that period. It is retrospective. The return analysis separately uses only holding reports available before the start of the measurement window. Current closing prices and trailing changes through 24 December remain available under Columns and company details.

## Explore

- [All stocks](https://harsh-github007.github.io/indian-electronics/) places changes in FII and DII ownership and their sum alongside prices, valuation and growth. The default sort ranks combined changes from largest to smallest. Pick a comparison period or choose extra columns and a trailing return period. Search by company, symbol or ISIN. Open a company to see its filings, financials, monthly history and a price chart.
- [Return analysis](https://harsh-github007.github.io/indian-electronics/?view=analysis) compares performance after ownership disclosures. Select a group to see the underlying stocks. The quarter, time window, watchlist, segment and search filters apply to the sample. The CSV contains the matching cases in the displayed order, including underlying dates, returns and source links.
- [Combined change](https://harsh-github007.github.io/indian-electronics/?view=analysis&by=move_total) separates net increases from net decreases. FII and DII can move in opposite directions. A rise in their sum can coincide with one holder group reducing its stake.

## Return study

Two adjacent quarter pairs per stock give 72 observations. Changes in ownership are in percentage points. Each quarter uses its own share count. Total change adds the two differences before rounding. Mutual funds are already included in DII.

1. Match each archived shareholding file to the NSE broadcast date in [disclosures.js](docs/disclosures.js). Use the later publication date of both versions, including any correction. This matters for the revised Blue Star March report that became public after its June report.
2. Use the first NSE session close strictly after that date. Measure the percentage change from that close to the close 5, 21, 42 or 63 trading sessions later. Calculate the Nifty 50 price return on precisely those dates. Excess is the stock return less the index return in percentage points.
3. Group by direction at full precision. Show the number of cases, arithmetic mean and median returns, counts of positive and benchmark-beating cases and mean excess. Every eligible stock-quarter has equal weight. Incomplete windows are excluded. All 72 cases have 5, 21 and 42 sessions. Only the 36 June cases have 63 sessions.

This is a descriptive sample. Stocks can repeat and windows overlap. These results do not establish causation or indicate a trading strategy. The share count, issue dates, filing links and additional disclosures can be inspected for individual companies. Additional intra-quarter reports do not enter the study.

## Run locally

Open [docs/index.html](docs/index.html) from a local copy or serve the docs directory.

```sh
python3 -m http.server 8000 --directory docs --bind 127.0.0.1
```

Visit [localhost](http://127.0.0.1:8000). The site runs without package installation, API keys, an application server or an AI service. Run the data checks with Node.js 18 or newer.

```sh
node --check docs/app.js
node test.cjs
```

## Snapshot

| Coverage | Period |
| --- | --- |
| 36 companies in 6 segments | Curated sample of NSE equities |
| 248 trading sessions | 24 December 2025 to 24 December 2026 |
| Financial results | September 2025 to September 2026 |
| Institutional and promoter stakes | March, June and September 2026, plus nine additional reports |
| Market-wide FII and DII net cash activity | January through November 2026, plus December through 24 December |
| Tracked fund balances | Up to 33 matched securities through November 2026 |

These files contain a dated research snapshot. There is no live quote service. The basket uses today's company list at all start dates and can have selection bias. Price returns exclude dividends, trading costs and taxes. The Nifty 50 series is the price index.

## Sources and calculations

- [NSE company shareholding disclosures](https://www.nseindia.com/companies-listing/compliance-information-compliance-calendar-main-board) follow a quarterly schedule. The Qtr return column covers the quarter itself. Return analysis measures the subsequent period. The company view lists additional reports by effective date with changes since the preceding report.
- [Provisional cash activity](https://trendlyne.com/macro-data/fii-dii/month/cash-month/) measures net buying across the Indian market in ₹ crore. Month-on-month changes subtract the preceding month’s net activity. December 2026 is incomplete, so no change against a full month is shown. The market series has its own CSV export under Market flows.
- [Fund disclosures compiled by MF Scanner](https://mfscanner.com/) supply tracked month-end share balances. Issuer pages were matched on ISIN. Comparisons require two consecutive balances for the same security. Changes in fund coverage or capital can affect the difference. Missing balances are left blank. MF data covers part of domestic ownership and cannot establish total monthly DII or FII changes for a stock.
- Monthly price returns use the preceding month’s last exchange close as the base. The January comparison starts on 31 December 2025. The monthly table in each company view includes the index return for comparison.

- [NSE daily reports](https://www.nseindia.com/all-reports) supply closing prices and benchmark values. The [24 December bhavcopy](https://nsearchives.nseindia.in/content/cm/BhavCopy_NSE_CM_0_0_0_20261224_F_0000.csv.zip) and [security master](https://nsearchives.nseindia.in/content/cm/NSE_CM_security_24122026.csv.gz) supply the values for the optional latest market snapshot. Quarter-end market capitalisation uses the corresponding closing price and the contemporaneous issued share count from that quarter’s ownership filing.
- [Shareholding returns](https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern) and financial results are linked per company in [snapshot.js](docs/snapshot.js). Ownership fields are share counts. The app divides by issued shares in each period to get percentages, then subtracts the earlier percentages from the later ones. Where the mutual fund line was absent, zero was inferred only when the other domestic categories fully explained the subtotal.
- Sales are revenue from operations. PAT is total profit after tax. Values are in ₹ crore except prices and basic EPS, which are in rupees. Quarter P/E divides the quarter close by four quarters of basic EPS through that quarter. Sales and PAT growth default to sequential quarters. YoY comparisons appear only where the same quarter of the prior year is available. Growth rates with a non-positive base and P/E with non-positive trailing earnings are blank in exports.
- Shivalik Bimetal’s historical series is adjusted for its [2-for-1 bonus issue](https://nsearchives.nseindia.in/corporate/SBCL_18122026140631_Intimation.pdf). The quarter view restores its original price and EPS basis to match the pre-bonus share count. Other price series use reported closes. HBL Engineering's September 2025 sales and profit subtract [June 2025](https://nsearchives.nseindia.in/corporate/xbrl/INTEGRATED_FILING_INDAS_1507979_09082025074419_WEB.xml) from first-half results. Its comparative EPS is omitted. Data Patterns uses standalone figures throughout. For Netweb and Syrma, March 2026 quarterly figures were reconciled to annual less nine-month results.
- In several issuer filings for Apollo Micro Systems, Netweb and Sterlite Technologies the ISIN text differs from the exchange security master. These records were matched by ticker and company name. A March 2026 Cyient DLM ticker typo was checked against the ISIN and issuer name.

## Maintenance

The monthly and extra filing inputs live in `docs/activity.js`. Match all updated quarter-end reports and additional filings to NSE broadcast dates in `docs/disclosures.js` using the archive file name, ticker and reporting date. The study calculations live in `docs/analysis.js`. Keep the prior December as the flow baseline. Update the partial-month marker in `docs/calendar.js`, the date labels in `docs/app.js` and the tests together at each refresh.

The deployable files live in `docs/`. Hosting uses relative paths, so the same directory works under a repository subpath. Core stock information, prices and earnings are stored in `docs/snapshot.js`. To update the snapshot, align all prices and the benchmark to the same ascending session dates, verify corporate actions and share counts, replace the relevant report periods and links, and update the corresponding period labels and tests. Keep the per-company reporting basis consistent. Run the checks above before publication.

The company groups are editorial classifications. Some businesses have material revenue outside electronics. Changes in institutional percentages may reflect dilution, transfers or reclassification. This project is for research only.
