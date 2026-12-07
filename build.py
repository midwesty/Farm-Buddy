# Makes a single-file copy of the game for testing inside the Claude chat (dist/index.html).
# The real game (index.html + data/ + src/) needs no build step; this is only for the chat artifact.
import os, re, json
B = os.path.dirname(os.path.abspath(__file__))
rd = lambda *p: open(os.path.join(B, *p), encoding='utf-8').read()
page = rd('index.html'); boot = rd('src', 'boot.js')
build = re.search(r'var FB_BUILD = "([^"]+)"', page).group(1)
names = lambda key: re.findall(r'"([^"]+)"', re.search(r'var ' + key + r' = \[([^\]]*)\]', boot).group(1))
D = {}; FILES = {}
for n in names('DATA'):
    part = json.loads(rd('data', n + '.json')); D.update(part); FILES[n] = list(part.keys())
D['build'] = build
code = '\n'.join(rd('src', n + '.js') for n in names('CODE'))
shell = page.split('<!-- SHELL -->')[1].split('<!-- /SHELL -->')[0]
head = page.split('<!-- SHELL -->')[0]
css = '<style>\n' + rd('src', 'style.css') + '\n</style>\n'
head = re.sub(r"<script>document\.write\('<link[^\n]*\n", lambda m: css, head)
html = head + shell + '''
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
var FB_DATA = ''' + json.dumps(D, separators=(',', ':')).replace('</', '<\\/') + ''';
var FB_FILES = ''' + json.dumps(FILES) + ''';
''' + code + '''
</script>
</body></html>
'''
os.makedirs(os.path.join(B, 'dist'), exist_ok=True)
open(os.path.join(B, 'dist', 'index.html'), 'w', encoding='utf-8').write(html)
print(len(html), 'bytes, build', build)
