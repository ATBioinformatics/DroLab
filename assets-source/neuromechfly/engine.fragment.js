async function buildFly(){
 const pack=parent.NMFpack
 const bytes=s=>Uint8Array.from(atob(s),t=>t.charCodeAt(0))
 async function unpack(s){return new Response(new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
 async function moduleOf(s){let u=URL.createObjectURL(new Blob([await unpack(s)],{type:'text/javascript'}));try{return await import(u)}finally{URL.revokeObjectURL(u)}}
 const [T,api,body,wasm]=await Promise.all([moduleOf(pack.three),moduleOf(pack.code),unpack(pack.body),unpack(pack.wasm)])
 const {Controller,loadMujoco,buildMeshes,syncMeshes}=api.helpers(T)
 const {geometry,xml,meta}=JSON.parse(new TextDecoder().decode(body))
 const mj=await loadMujoco({wasmBinary:new Uint8Array(wasm)})
 mj.FS.mkdir('/fly')
 Object.entries(geometry).forEach(([name,buf])=>mj.FS.writeFile('/fly/'+name,bytes(buf)))
 mj.FS.writeFile('/fly/fly.xml',xml)
 const model=mj.mj_loadXML?mj.mj_loadXML('/fly/fly.xml'):mj.MjModel.from_xml_path('/fly/fly.xml')
 const data=new mj.MjData(model),ctrl=new Controller(meta),root=model.jnt_bodyid[0],group=buildMeshes(model,meta)
 if(model.nu!==48||model.nq!==73)throw Error('Unsupported NeuroMechFly model')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.04,160)
 const board=document.createElement('canvas')
 board.setAttribute('aria-label','NeuroMechFly walking model. Drag to orbit and scroll to zoom.')
 board.width=1049;board.height=616
 const gl=board.getContext('webgl2',{antialias:true,alpha:false})
 const renderer=gl?new T.WebGLRenderer({canvas:board,context:gl,antialias:true}):null
 if(!renderer){board.width=824;board.height=484}
 const ctx=renderer?null:board.getContext('2d',{willReadFrequently:true})
 scene.background=new T.Color(0x12334e)
 scene.fog=new T.FogExp2(0x142733,.012)
 camera.up.set(0,0,1)
 scene.add(group,new T.HemisphereLight(0xfaffff,0xbeb2a4,1.95))
 for(const [x,y,z,c,w] of [[5,-6,9,0xfff3dd,2.25],[-4,7,5,0xd8f6ff,2.5],[-4,-4,1,0xffd9af,.66]]){
  let light=new T.DirectionalLight(c,w);light.position.set(x,y,z);scene.add(light)
 }
 const ground=new T.Mesh(new T.PlaneGeometry(220,220),new T.MeshBasicMaterial({color:0x142733}))
 const grid=new T.GridHelper(160,160,0x315563,0x223c48)
 grid.rotation.x=Math.PI/2;grid.position.z=.002;ground.position.z=-.003
 scene.add(ground,grid)
 const shade=document.createElement('canvas');shade.width=shade.height=128
 const brush=shade.getContext('2d'),fade=brush.createRadialGradient(64,64,3,64,64,63)
 fade.addColorStop(0,'rgba(0,7,20,.74)');fade.addColorStop(.6,'rgba(0,10,26,.38)');fade.addColorStop(1,'rgba(0,10,26,0)')
 brush.fillStyle=fade;brush.fillRect(0,0,128,128)
 const shadow=new T.Mesh(new T.PlaneGeometry(4.3,2.1),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false}))
 scene.add(shadow)
 const trail=[],traceGeometry=new T.BufferGeometry(),track=new T.BufferAttribute(new Float32Array(1200),3)
 traceGeometry.setAttribute('position',track);traceGeometry.setDrawRange(0,0)
 const pathLine=new T.Line(traceGeometry,new T.LineBasicMaterial({color:0x4cd9cc}))
 pathLine.frustumCulled=false;scene.add(pathLine)
 const limbs=ctrl.legs,items=group.userData.items
 for(const item of items){
  const name=item.mesh.userData.name
  item.leg=limbs.findIndex(l=>name.includes('/'+l+'_'))
  const mat=item.mesh.material
  if(name.includes('_wing')){mat.color.set(0xd5f7ff);mat.opacity=.41;mat.transparent=true;mat.depthWrite=false;mat.roughness=.3}
  if(name.includes('_eye')){mat.color.set(0xbd3224);mat.roughness=.38}
  if(item.leg>=0)mat.color.lerp(new T.Color(0xd48c48),.42)
  item.color=mat.color.clone()
 }
 let stage,pane,frame=0,mode=0,paused=false,gain=[0,0],pressed=[0,0,0,0,0,0],pulses=pressed.slice(),selected='',count=0,sim=0,theta=0,elevation=0,dist=0,previous,origin,goal,az,from,dir,viewIdx,drag=null,dirty=true,atRest=true
 const action=new Float64Array(6),point=new T.Vector3(),ctr=new T.Vector3(),phaseLabels=['Left front','Left middle','Left hind','Right front','Right middle','Right hind']
 const position=()=>[data.xpos[3*root],data.xpos[3*root+1]]
 const heading=()=>Math.atan2(data.xmat[9*root+3],data.xmat[9*root])
 function reset(){
  mj.mj_resetDataKeyframe(model,data,0);mj.mj_forward(model,data);ctrl.reset()
  for(let i=0;i<6;i++)ctrl.phases[i]=ctrl.tripodMap[i]*Math.PI
  gain=[0,0];pressed.fill(0);pulses.fill(0);selected='';sim=0;count=0;paused=false;previous=0;atRest=true;dirty=true;drag=null
  for(let n=0;n<170;n++){if(mode===0)ctrl.stepCPG(data.ctrl,0,0);else ctrl.stepSingle(data.ctrl,action.fill(0));mj.mj_step(model,data)}
