"""Compare direct lighting on the same frame without the decorative halo."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('BROWSER_PATH'),args=['--enable-unsafe-swiftshader'])
    t=b.new_page(ignore_https_errors=True,viewport={'width':1100,'height':900},reduced_motion='reduce')
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('console',lambda m:errors.append(m.text[:400]) if 'Shader Error' in m.text else None)
    t.set_default_timeout(30000)
    t.goto(os.getenv('SITE','http://localhost:8123')+'/robotics-lab.html#build')
    t.select_option('#template','Land rover')
    t.get_by_role('button',name='+ LED light',exact=True).click()
    t.click('#outlineTitle')
    expect(t.locator('#outlineList')).to_contain_text('1 × LED light')
    # Retain the rendered scene through Three's public scene callback for the comparison.
    t.evaluate("""async () => {
      const T=await import('/vendor/three/three.module.js');
      T.Scene.prototype.onAfterRender=function(gl,scene,camera){
        if(gl.domElement.id==='studio' && camera.isPerspectiveCamera && !gl.getRenderTarget())
          window.shot={gl,scene,camera};
      };
    }""")
    for level in ['low','medium','high']:
        t.select_option('#quality',level)
        t.click('#runRobot')
        expect(t.locator('#runRobot')).to_have_text('Next move')
        diff=t.evaluate("""() => {
          const {gl,scene,camera}=window.shot;
          const lights=[];
          scene.traverseVisible(m=>{
            if(m.isPointLight)lights.push(m);
            if(m.material?.uniforms?.tint)m.visible=false;
          });
          if(lights.length!==1)throw Error('Expected a powered LED');
          const ctx=gl.getContext(), w=ctx.drawingBufferWidth,h=ctx.drawingBufferHeight;
          function read(intensity){
            lights[0].intensity=intensity;
            gl.render(scene,camera);
            const buf=new Uint8Array(w*h*4);
            ctx.readPixels(0,0,w,h,ctx.RGBA,ctx.UNSIGNED_BYTE,buf);
            return buf;
          }
          const lit=read(lights[0].intensity), dark=read(0);
          let n=0;
          for(let i=0;i<lit.length;i+=4)if(lit[i+2]-dark[i+2]>5)n++;
          return n;
        }""")
        print(level,diff,'brighter pixels')
        assert diff>50
        t.click('#stopRobot')
    t.evaluate("""async () => {
      const T=await import('/vendor/three/three.module.js');
      T.Scene.prototype.onAfterRender=function(renderer,scene){
        if(renderer.domElement.id!=='arena')return;
        window.arenaLights=0;
        scene.traverseVisible(m=>{if(m.isPointLight && m.intensity>0)window.arenaLights++});
      };
    }""")
    t.click('nav a[href="#code"]')
    t.get_by_role('button',name='Add move',exact=True).click()
    t.click('#run')
    t.wait_for_function('window.arenaLights===1')
    t.click('#stop')
    t.wait_for_function('window.arenaLights===0')
    print('Program power and reset passed')
    assert not errors,errors
    b.close()
