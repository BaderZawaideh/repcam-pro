if(location.protocol==='file:'){
 const b=document.getElementById('global-message');
 b.hidden=false;b.classList.add('err');
 b.textContent='This app needs a local web address for its camera model and modules. Close this tab, extract the ZIP, and double-click Start RepCam.bat (Windows). See README.md for alternatives.';
}
