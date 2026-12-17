"""Explicitly paired, local-only Auto Clicker v1.5.25 integration."""
import json, os, re, time, urllib.request, urllib.error
from pathlib import Path

class ClickerBridge:
    def __init__(self, session=None):
        self.session = Path(session) if session else Path(os.environ['LOCALAPPDATA']) / 'CavemanFocus' / 'AutoClicker' / 'spider-session.json'
    def _request(self, path, body=None):
        try:
            pair = json.loads(self.session.read_text(encoding='utf-8-sig'))
        except (OSError, ValueError):
            raise RuntimeError('Auto Clicker is not paired. Select Enable Spider direct in its Chrome / Spider tab.') from None
        origin, token = pair.get('origin',''), pair.get('token','')
        if not re.fullmatch(r'http://127\.0\.0\.1:187(?:6[5-9]|7[0-5])', origin) or not re.fullmatch(r'[0-9a-f]{64}', token):
            raise RuntimeError('Invalid local Clicker pairing.')
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args, **kwargs): return None
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        headers = {'X-Clicker-Token':token,'Origin':origin,'Content-Type':'application/json'}
        req = urllib.request.Request(origin+path, data=None if body is None else json.dumps(body, allow_nan=False).encode(), headers=headers)
        try:
            with opener.open(req, timeout=8) as response:
                result=json.loads(response.read(2*1024*1024))
        except (OSError, ValueError):
            raise RuntimeError('Clicker request failed or timed out. Check status; never blindly repeat a start.') from None
        if not isinstance(result,dict) or result.get('ok') is False:
            raise RuntimeError('Clicker rejected the command. Check its local status.')
        return result
    def status(self): return self._request('/api/status')
    def config(self): return self._request('/api/config')
    def command(self, command, config=None, hwnd=0, title=""):
        if command not in ('validate','start','once','apply','stop','pause','resume','spider_once','spider_stop'): raise ValueError('Unknown Clicker command')
        if command in ('stop','spider_stop'): return self._request('/api/command',{'command':command})
        s=self.status()
        body={'command':command,'runId':s['runId'],'stopEpoch':s['stopEpoch'],'expiresAt':int(time.time()*1000)+8000}
        if config is not None: body['config']=config
        if command=='spider_once': body.update(spiderWindow=hwnd,spiderTitle=title)
        return self._request('/api/command',body)
    def preset(self, steps, target, live=False):
        if not isinstance(steps,list) or not 1<=len(steps)<=40: raise ValueError('Provide 1–40 macro steps')
        if not isinstance(target,str) or not re.fullmatch(r'[a-zA-Z0-9_.-]{1,80}',target): raise ValueError('Provide an exact target process name')
        allowed={'Key press','Wait','Left click','Right click','Move cursor','Scroll vertical','Scroll horizontal'}
        rows=[]
        for step in steps:
            if not isinstance(step,dict) or step.get('Action') not in allowed: raise ValueError('Unsupported preset action')
            row={'Action':step['Action'],'Key':str(step.get('Key','Space')),'X':int(step.get('X',0)),'Y':int(step.get('Y',0)),'Move':step.get('Move') is True,'Delay':float(step.get('Delay',100)),'Hold':float(step.get('Hold',0)),'Wheel':int(step.get('Wheel',120))}
            if not 0<=row['Delay']<=5000 or not 0<=row['Hold']<=5000: raise ValueError('Timing out of range')
            if row['Action']=='Key press' and not re.fullmatch(r'[A-Za-z0-9]|Space|Up|Down|Left|Right|Shift|Ctrl|Tab|Escape',row['Key'],re.I): raise ValueError('Use a single gameplay key')
            rows.append(row)
        config=self.config()
        config.update(Sequence=True,Steps=rows,Count=1,Duration=30,StartDelay=0,Interval=100,Variance=0,Jitter=0,Speed=1,MoveTime=0,DryRun=not live,TargetProcess=target,Minimize=False,Restore=False,Beep=False)
        self.command('validate',config)
        return config
