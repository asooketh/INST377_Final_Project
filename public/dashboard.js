const lastVisit = localStorage.getItem('lastVisit');
let watchlist = [];

function getRisk(classification) {
  if (classification == 'Class I') {
    return { name: 'Serious', css: 'serious' };
  } else if (classification == 'Class II') {
    return { name: 'Moderate', css: 'moderate' };
  } else if (classification == 'Class III') {
    return { name: 'Low', css: 'low' };
  }
  return { name: 'Not classified', css: '' };
}

function matchesWatchlist(recall) {
  const text = (recall.product_description + ' ' + recall.reason_for_recall + ' ' + recall.recalling_firm).toLowerCase();
  let match = false;

  watchlist.forEach((item) => {
    if (text.includes(item.keyword.toLowerCase())) {
      match = true;
    }
  });
  return match;
}

function isNew(recall) {
  return lastVisit && new Date(recall.first_seen) > new Date(lastVisit);
}

function addBadge(parent, text, css) {
  const badge = document.createElement('span');
  badge.setAttribute('class', 'badge ' + css);
  badge.textContent = text;
  parent.appendChild(badge);
}

function addLine(parent, tag, text) {
  const line = document.createElement(tag);
  line.textContent = text;
  parent.appendChild(line);
}

async function loadWatchlist() {
  await fetch('/watchlist')
    .then((result) => result.json())
    .then((resultJson) => {
      watchlist = resultJson;

      const chips = document.getElementById('watchlistChips');
      chips.innerHTML = '';

      watchlist.forEach((item) => {
        const chip = document.createElement('span');
        chip.setAttribute('class', 'chip');
        chip.textContent = item.keyword;
        chips.appendChild(chip);
      });
    });
}

async function addKeyword() {
  await fetch('/watchlist', {
    method: 'POST',
    body: JSON.stringify({
      keyword: document.getElementById('newKeyword').value,
    }),
    headers: {
      'content-type': 'application/json',
    },
  }).then((result) => result.json());

  document.getElementById('newKeyword').value = '';
  await loadWatchlist();
  await loadRecalls();
}

async function syncRecalls() {
  await fetch('/sync', { method: 'POST' }).then((result) => result.json());
  await loadRecalls();
}

async function loadRecalls() {
  const keyword = document.getElementById('keyword').value;
  const risk = document.getElementById('risk').value;
  const state = document.getElementById('state').value;

  await fetch(`/recalls?keyword=${encodeURIComponent(keyword)}&risk=${encodeURIComponent(risk)}&state=${state}`)
    .then((result) => result.json())
    .then((resultJson) => {
      const recalls = [];
      resultJson.forEach((recall) => {
        if (!document.getElementById('onlyWatchlist').checked || matchesWatchlist(recall)) {
          recalls.push(recall);
        }
      });

      const list = document.getElementById('recallList');
      list.innerHTML = '';

      if (recalls.length == 0) {
        list.textContent = 'No recalls found. Press Update from FDA to load the newest recalls.';
      }

      let newMatches = 0;

      recalls.forEach((recall) => {
        const risk = getRisk(recall.classification);
        const card = document.createElement('div');
        card.setAttribute('class', 'recall ' + risk.css);

        addBadge(card, risk.name, risk.css);
        if (isNew(recall)) {
          addBadge(card, 'NEW', 'new');
        }
        if (matchesWatchlist(recall)) {
          addBadge(card, 'Watchlist match', 'match');
          if (isNew(recall)) {
            newMatches++;
          }
        }

        addLine(card, 'h3', recall.product_description);
        addLine(card, 'p', recall.recalling_firm + ' (' + recall.state + ') - Reported ' + recall.report_date);
        addLine(card, 'p', 'Reason: ' + recall.reason_for_recall);
        addLine(card, 'p', 'Distribution: ' + recall.distribution_pattern);

        list.appendChild(card);
      });

      const banner = document.getElementById('banner');
      if (newMatches > 0) {
        banner.textContent = newMatches + ' new recalls match your watchlist since your last visit';
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    });
}

async function loadMonthChart() {
  await fetch('/trends/month')
    .then((result) => result.json())
    .then((resultJson) => {
      new Chart(document.getElementById('monthChart'), {
        type: 'line',
        data: {
          labels: resultJson.map((item) => item.label),
          datasets: [{
            label: 'Recalls',
            data: resultJson.map((item) => item.count),
            borderColor: '#2563eb',
            backgroundColor: '#2563eb',
          }],
        },
      });
    });
}

async function loadReasonChart() {
  await fetch('/trends/reasons')
    .then((result) => result.json())
    .then((resultJson) => {
      new Chart(document.getElementById('reasonChart'), {
        type: 'bar',
        data: {
          labels: resultJson.map((item) => item.label),
          datasets: [{
            label: 'Recalls',
            data: resultJson.map((item) => item.count),
            backgroundColor: '#2563eb',
          }],
        },
        options: { indexAxis: 'y' },
      });
    });
}

async function loadClassificationCounts() {
  await fetch('/trends/classification')
    .then((result) => result.json())
    .then((resultJson) => {
      resultJson.forEach((item) => {
        if (item.label == 'Class I') {
          document.getElementById('seriousCount').textContent = item.count;
        } else if (item.label == 'Class II') {
          document.getElementById('moderateCount').textContent = item.count;
        } else if (item.label == 'Class III') {
          document.getElementById('lowCount').textContent = item.count;
        }
      });
    });
}

async function loadMap() {
  const map = L.map('map').setView([39, -98], 4);

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  await fetch('/trends/state')
    .then((result) => result.json())
    .then((resultJson) => {
      resultJson.forEach((item) => {
        if (stateCoords[item.label]) {
          L.circleMarker(stateCoords[item.label], {
            radius: Math.sqrt(item.count) / 2 + 3,
            color: '#c0392b',
            fillOpacity: 0.5,
          })
            .addTo(map)
            .bindPopup(item.label + ': ' + item.count + ' recalls');
        }
      });
    });
}

async function loadPage() {
  const stateSelect = document.getElementById('state');
  for (const code in stateCoords) {
    stateSelect.add(new Option(code, code));
  }

  await loadWatchlist();
  await loadRecalls();

  localStorage.setItem('lastVisit', new Date().toISOString());

  loadClassificationCounts();
  loadMonthChart();
  loadReasonChart();
  loadMap();
}

window.onload = loadPage;
