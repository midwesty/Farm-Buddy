import os
B=os.path.dirname(os.path.abspath(__file__)); S=os.path.join(B,'src')
r=lambda f: open(os.path.join(S,f)).read()
html='''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#f3e6c8">
<title>Farm Buddy</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;800&display=swap" rel="stylesheet">
<style>
'''+r('style.css')+'''
</style></head><body>
'''+r('shell.html')+'''
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
'''+r('data.js')+'\n'+r('sim.js')+'\n'+r('house.js')+'\n'+r('life.js')+'\n'+r('render.js')+'\n'+r('services.js')+'\n'+r('ui.js')+'\n'+r('career.js')+'\n'+r('kitchen.js')+'''
</script>
</body></html>
'''
open(os.path.join(B,'dist','index.html'),'w').write(html)
print(len(html), 'bytes')
