import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {unzlibSync} from 'fflate'
export function binary(s) {return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
export function unpack(s){return unzlibSync(binary(s))}
export function viewer(el){
 const scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,0.01,100)
 const canvas=document.createElement('canvas')
 canvas.id='cad'
 el.prepend(canvas)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 cam.up.set(0,0,1)
 const controls=new OrbitControls(cam,canvas)
 controls.enablePan=false
 controls.minZoom=.45
 controls.maxZoom=6
 const draw=()=>renderer.render(scene,cam)
 controls.addEventListener('change',draw)
 let model,wire
 scene.add(new T.HemisphereLight(0xffffff,0x929fc0,1.7))
 for(const [x,y,z,v,col] of [[-2,-3,6,2.25,0xffffff],[2,4,1,1.55,0xb8ceff],[4,-2,1,.45,0xffffff]]){
   const l=new T.DirectionalLight(col,v);l.position.set(x,y,z);scene.add(l)
 }
 function size(){
   const {clientWidth:w,clientHeight:h}=el
   if(!w||!h)return
   renderer.setSize(w,h,false)
   const a=w/h
   cam.top=Math.max(.65,.69/a);cam.bottom=-cam.top
   cam.right=cam.top*a;cam.left=-cam.right
   cam.updateProjectionMatrix();draw()
 }
 new ResizeObserver(size).observe(el)
 function reset(){cam.zoom=1;cam.position.set(3.1,-4.1,3.65);cam.lookAt(0,0,0);controls.update();size()}
 function show(m,keep){
   canvas.hidden=!m
   if(!m)return
   if(model){for(const x of [model,wire]){scene.remove(x);x.geometry.dispose();x.material.dispose()}}
   const bytes=unpack(m.data),g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(new Float32Array(bytes.buffer,bytes.byteOffset,m.n*3),3))
   g.setIndex(new T.BufferAttribute(new Uint32Array(bytes.buffer,bytes.byteOffset+m.n*12,m.triangles*3),1))
   g.center()
   const p=new T.Vector3()
   g.boundingBox.getSize(p)
   const ratio=1/Math.max(p.x,p.y,p.z)
   g.scale(ratio,ratio,ratio)
   model=new T.Mesh(g.toNonIndexed(),new T.MeshStandardMaterial({color:0x96b0d6,metalness:.26,roughness:.42,side:T.DoubleSide}))
   model.geometry.computeVertexNormals()
   wire=new T.LineSegments(new T.EdgesGeometry(g,24),new T.LineBasicMaterial({color:0x102343,transparent:true,opacity:.82}))
   scene.add(model,wire);g.dispose()
   keep?draw():reset()
 }
 return {show,reset,edges(){if(wire){wire.visible=!wire.visible;draw();return wire.visible}}}
}
