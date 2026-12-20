async function loadInfo() {
  await fetch('/fda/info')
    .then((result) => result.json())
    .then((resultJson) => {
      document.getElementById('fdaInfo').innerHTML =
        resultJson.total + ' recalls on file. openFDA last updated ' + resultJson.lastUpdated + '.';
    });
}

window.onload = loadInfo;
