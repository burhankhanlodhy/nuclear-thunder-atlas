const picker=document.getElementById('file')
const statusLine=document.getElementById('status')
async function openAtlas(file){
 if(!file)return
 statusLine.textContent='Opening map…'
 try{
  const data=JSON.parse(await file.text())
  if(!data.maps?.length||!data.eras?.length||!data.assignments||!data.icons||!data.maps.every(m=>m.src.startsWith('data:image/png;base64,')&&m.sides.length===2))throw Error()
  window.snapshot=data
  const script=document.createElement('script')
  script.src='atlas.js'
  script.onload=()=>{document.getElementById('welcome').remove();window.dispatchEvent(new Event('resize'))}
  script.onerror=()=>{statusLine.textContent='Reload the page to retry.'}
  document.body.append(script)
 }catch{
  statusLine.textContent='Choose a Vector.atlas file created by AtlasUpdater.exe.'
  picker.value=''
 }
}
picker.onchange=()=>openAtlas(picker.files[0])
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(!window.snapshot)openAtlas(e.dataTransfer.files[0])}
