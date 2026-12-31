INSERT INTO holdings (scope, ticker, name, market, category, is_sample)
SELECT s.scope, h.ticker, h.name, h.market, h.category, TRUE
FROM (VALUES ('production'), ('preview')) AS s(scope)
CROSS JOIN (
  VALUES
    ('2330.TW', '台積電', 'TW', 'tw_semi'),
    ('2454.TW', '聯發科', 'TW', 'tw_semi'),
    ('2308.TW', '台達電', 'TW', 'tw_semi'),
    ('2382.TW', '廣達', 'TW', 'tw_semi'),
    ('0050.TW', '元大台灣50', 'TW', 'tw_etf'),
    ('006208.TW', '富邦台50', 'TW', 'tw_etf'),
    ('NVDA', 'NVIDIA', 'US', 'us_tech'),
    ('AMD', 'AMD 超微', 'US', 'us_tech'),
    ('ARM', 'Arm Holdings', 'US', 'us_tech'),
    ('AAPL', 'Apple', 'US', 'us_tech'),
    ('AVGO', 'Broadcom', 'US', 'us_tech'),
    ('QQQ', 'Invesco QQQ', 'US', 'us_etf'),
    ('VOO', 'Vanguard S&P 500', 'US', 'us_etf')
) AS h(ticker, name, market, category)
ON CONFLICT (scope, ticker) DO NOTHING;

INSERT INTO transactions (id, scope, ticker, trade_date, shares, price, fee, note, is_sample)
SELECT
  'sample-' || s.scope || '-' || t.suffix,
  s.scope,
  t.ticker,
  t.trade_date::date,
  t.shares,
  t.price,
  t.fee,
  t.note,
  TRUE
FROM (VALUES ('production'), ('preview')) AS s(scope)
CROSS JOIN (
  VALUES
    ('2330-1', '2330.TW', '2025-03-10', 15, 1680, 36, '範例定期定額'),
    ('2330-2', '2330.TW', '2025-09-12', 10, 1890, 28, '範例定期定額'),
    ('2454-1', '2454.TW', '2025-04-08', 8, 2980, 36, '範例定期定額'),
    ('2308-1', '2308.TW', '2025-05-15', 20, 920, 28, '範例定期定額'),
    ('2382-1', '2382.TW', '2025-06-10', 40, 245, 20, '範例定期定額'),
    ('0050-1', '0050.TW', '2025-02-05', 300, 78.5, 35, '範例定期定額'),
    ('0050-2', '0050.TW', '2025-11-05', 200, 84.2, 25, '範例定期定額'),
    ('006208-1', '006208.TW', '2025-07-08', 150, 168, 38, '範例定期定額'),
    ('NVDA-1', 'NVDA', '2025-03-18', 12, 108.4, 0, '範例定期定額'),
    ('NVDA-2', 'NVDA', '2025-10-18', 8, 121.2, 0, '範例定期定額'),
    ('AMD-1', 'AMD', '2025-04-22', 6, 390, 0, '範例定期定額'),
    ('ARM-1', 'ARM', '2025-05-20', 10, 148.5, 0, '範例定期定額'),
    ('AAPL-1', 'AAPL', '2025-01-14', 10, 245, 0, '範例定期定額'),
    ('AVGO-1', 'AVGO', '2025-08-12', 5, 310, 0, '範例定期定額'),
    ('QQQ-1', 'QQQ', '2025-02-11', 8, 520, 0, '範例定期定額'),
    ('VOO-1', 'VOO', '2025-06-17', 6, 545, 0, '範例定期定額')
) AS t(suffix, ticker, trade_date, shares, price, fee, note)
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_settings (scope, key, value)
SELECT s.scope, 'sample_banner_dismissed', 'false'
FROM (VALUES ('production'), ('preview')) AS s(scope)
ON CONFLICT (scope, key) DO NOTHING;
