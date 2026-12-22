"""Silent stand-in for speech-dispatcher, for a machine without a sound card. Orca decides the words as usual; nothing is heard."""
import threading
class CallbackType: INDEX_MARK='index_marks'; BEGIN='begin'; END='end'; CANCEL='cancel'; PAUSE='pause'; RESUME='resume'
class Priority: IMPORTANT='important'; MESSAGE='message'; TEXT='text'; NOTIFICATION='notification'; PROGRESS='progress'
class PunctuationMode: ALL='all'; NONE='none'; SOME='some'; MOST='most'
class DataMode: TEXT='text'; SSML='ssml'
class Scope: SELF='self'; ALL='all'
class SSIPError(Exception): pass
class SSIPCommunicationError(SSIPError): pass
class SSIPCommandError(SSIPError): pass
class SpawnError(Exception): pass
class SSIPClient:
    def __init__(self,*a,**k): self.v=50
    def speak(self,text,callback=None,event_types=None):
        if callback:
            def run():
                callback(CallbackType.BEGIN); callback(CallbackType.END)
            threading.Timer(0.05,run).start()
    def list_output_modules(self): return ('silent',)
    def get_output_module(self): return 'silent'
    def list_synthesis_voices(self,*a,**k): return ()
    def __getattr__(self,name):
        if name.startswith('__'): raise AttributeError(name)
        return lambda *a,**k: 50 if name.startswith('get_') else None
Speaker=Client=SSIPClient
