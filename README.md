# Circuit Atlas

A browser-based screener for 36 Indian electronics stocks listed on the National Stock Exchange. It compares an equal-weight basket with the Nifty 50 and lets you inspect the underlying companies, financial statements and institutional stakes.

## Explore

- Compare one week, one month, three months, six months or a year of closing prices.
- Select a segment, sort the table, search by ticker, company or ISIN, and open a row for five reporting periods and links to original filings.
- Compare total foreign and domestic institutional ownership. Mutual funds are included in domestic holdings.
- Save stocks in the current browser. Export the filtered rows in the selected order as CSV.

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
| Mutual fund, foreign, domestic and promoter stakes | 30 June and 30 September 2026 |

These files contain a dated research snapshot. There is no live quote service. The basket uses today's company list at all start dates and can have selection bias. The historical return is the average of each constituent's price change from the chosen date. It excludes dividends, trading costs and taxes. The Nifty 50 series is the price index.

## Sources and calculations

- [NSE daily reports](https://www.nseindia.com/all-reports) supply closing prices and benchmark values. The [24 December bhavcopy](https://nsearchives.nseindia.in/content/cm/BhavCopy_NSE_CM_0_0_0_20261224_F_0000.csv.zip) and [security master](https://nsearchives.nseindia.in/content/cm/NSE_CM_security_24122026.csv.gz) supply the closing price and issued shares used for market capitalisation.
- [Shareholding returns](https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern) and financial results are linked per company in [snapshot.js](docs/snapshot.js). Ownership fields are share counts. The app divides by issued shares in each period to get percentages, then subtracts June percentages from September percentages. Where the mutual fund line was absent, zero was inferred only when the other domestic categories fully explained the subtotal.
- Sales are revenue from operations. PAT is total profit after tax. Values are in ₹ crore except prices and basic EPS, which are in rupees. Trailing P/E uses the latest close divided by the last four quarters of basic EPS. Growth rates with a non-positive base and P/E with non-positive trailing earnings are blank in exports.
- Shivalik Bimetal's historical prices and EPS reflect its [2-for-1 bonus issue](https://nsearchives.nseindia.in/corporate/SBCL_18122026140631_Intimation.pdf). Other price series use reported closes. HBL Engineering's September 2025 sales and profit subtract [June 2025](https://nsearchives.nseindia.in/corporate/xbrl/INTEGRATED_FILING_INDAS_1507979_09082025074419_WEB.xml) from first-half results. Its comparative EPS is omitted. Data Patterns uses standalone figures throughout. For Netweb and Syrma, March 2026 quarterly figures were reconciled to annual less nine-month results.
- In several issuer filings for Apollo Micro Systems, Netweb and Sterlite Technologies the ISIN text differs from the exchange security master. These records were matched by ticker and company name. A March 2026 Cyient DLM ticker typo was checked against the ISIN and issuer name.

## Maintenance

The deployable files live in `docs/`. Hosting uses relative paths, so the same directory works under a repository subpath. All company data is stored in `docs/snapshot.js`. To update the snapshot, align all prices and the benchmark to the same ascending session dates, verify corporate actions and share counts, replace the relevant report periods and links, and update the corresponding period labels and tests. Keep the per-company reporting basis consistent. Run the checks above before publication.

The company groups are editorial classifications. Some businesses have material revenue outside electronics. Changes in institutional percentages may reflect dilution, transfers or reclassification. This project is for research only.
