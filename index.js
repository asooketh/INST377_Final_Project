const express = require('express');
const bodyParser = require('body-parser');
const supabaseClient = require('@supabase/supabase-js');
const dotenv = require('dotenv');

const app = express();
const port = 3000;
dotenv.config();

app.use(bodyParser.json());
app.use(express.static(__dirname + '/public'));

// Initialize Supabase Client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = supabaseClient.createClient(supabaseUrl, supabaseKey);

const fdaUrl = 'https://api.fda.gov/food/enforcement.json';

app.get('/', (req, res) => {
  res.sendFile('public/index.html', { root: __dirname });
});

app.get('/recalls', async (req, res) => {
  console.log('Attempting to get recalls');

  let query = supabase
    .from('recalls')
    .select()
    .order('report_date', { ascending: false })
    .limit(100);

  const keyword = (req.query.keyword || '').replace(/[,()]/g, ' ').trim();
  if (keyword) {
    query = query.or(
      `product_description.ilike.%${keyword}%,reason_for_recall.ilike.%${keyword}%,recalling_firm.ilike.%${keyword}%`
    );
  }
  if (req.query.risk) {
    query = query.eq('classification', req.query.risk);
  }
  if (req.query.state) {
    query = query.eq('state', req.query.state);
  }

  const { data, error } = await query;

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    res.statusCode = 500;
    res.json({
      message: 'An error occurred when attempting to retrieve your data',
    });
  } else {
    res.json(data);
  }
});

app.post('/watchlist', async (req, res) => {
  console.log('Attempting to add watchlist keyword');
  console.log(`Request: ${JSON.stringify(req.body)}`);

  const keyword = (req.body.keyword || '').trim();

  if (!keyword) {
    res.statusCode = 400;
    res.json({ message: 'Please enter a keyword' });
    return;
  }

  const { data, error } = await supabase
    .from('watchlist')
    .insert([{ keyword: keyword }])
    .select();

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    res.statusCode = 500;
    res.json({
      message: 'An error occurred when attempting to save your data',
    });
  } else {
    res.json(data);
  }
});

app.get('/watchlist', async (req, res) => {
  const { data, error } = await supabase.from('watchlist').select().order('id');

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    res.statusCode = 500;
    res.json({
      message: 'An error occurred when attempting to retrieve your data',
    });
  } else {
    res.json(data);
  }
});

app.get('/trends/classification', async (req, res) => {
  console.log('Attempting to get classification counts from openFDA');

  const fda = await fetch(`${fdaUrl}?count=classification.exact`).then((result) => result.json());

  const counts = [];
  fda.results.forEach((item) => {
    counts.push({ label: item.term, count: item.count });
  });
  res.json(counts);
});

app.get('/trends/state', async (req, res) => {
  console.log('Attempting to get state counts from openFDA');

  const fda = await fetch(`${fdaUrl}?count=state.exact&limit=100`).then((result) => result.json());

  const counts = [];
  fda.results.forEach((item) => {
    counts.push({ label: item.term, count: item.count });
  });
  res.json(counts);
});

app.get('/trends/month', async (req, res) => {
  console.log('Attempting to get monthly counts from openFDA');

  const since = new Date();
  since.setFullYear(since.getFullYear() - 1);
  const sinceText = since.toISOString().slice(0, 10).replaceAll('-', '');

  const fda = await fetch(
    `${fdaUrl}?search=report_date:[${sinceText}+TO+30000101]&count=report_date&limit=1000`
  ).then((result) => result.json());

  const months = [];
  fda.results.forEach((day) => {
    const month = day.time.slice(0, 4) + '-' + day.time.slice(4, 6);
    const lastMonth = months[months.length - 1];

    if (lastMonth && lastMonth.label == month) {
      lastMonth.count += day.count;
    } else {
      months.push({ label: month, count: day.count });
    }
  });
  res.json(months);
});

app.get('/trends/reasons', async (req, res) => {
  console.log('Attempting to get recall reason counts from openFDA');

  const reasons = ['Listeria', 'Salmonella', 'Undeclared', 'Label'];
  const counts = [];

  for (const reason of reasons) {
    const fda = await fetch(`${fdaUrl}?search=reason_for_recall:"${reason}"&limit=1`).then((result) => result.json());
    counts.push({ label: reason, count: fda.meta.results.total });
  }
  res.json(counts);
});

app.post('/sync', async (req, res) => {
  console.log('Attempting to sync recalls from openFDA');

  const since = new Date();
  since.setDate(since.getDate() - 90);
  const sinceText = since.toISOString().slice(0, 10).replaceAll('-', '');

  const fda = await fetch(
    `${fdaUrl}?search=report_date:[${sinceText}+TO+30000101]&sort=report_date:desc&limit=100`
  ).then((result) => result.json());

  const rows = [];
  fda.results.forEach((recall) => {
    rows.push({
      recall_number: recall.recall_number,
      product_description: recall.product_description,
      recalling_firm: recall.recalling_firm,
      reason_for_recall: recall.reason_for_recall,
      classification: recall.classification,
      distribution_pattern: recall.distribution_pattern,
      state: recall.state,
      report_date: recall.report_date.slice(0, 4) + '-' + recall.report_date.slice(4, 6) + '-' + recall.report_date.slice(6, 8),
    });
  });

  const { error } = await supabase
    .from('recalls')
    .upsert(rows, { onConflict: 'recall_number', ignoreDuplicates: true });

  if (error) {
    console.log(`Error: ${JSON.stringify(error)}`);
    res.statusCode = 500;
    res.json({
      message: 'An error occurred when attempting to save your data',
    });
  } else {
    res.json({ message: `Synced ${rows.length} recalls` });
  }
});

app.get('/fda/info', async (req, res) => {
  const fda = await fetch(`${fdaUrl}?limit=1`).then((result) => result.json());

  res.json({
    total: fda.meta.results.total,
    lastUpdated: fda.meta.last_updated,
  });
});

app.listen(port, () => {
  console.log(`App is available on port: ${port}`);
});
