# Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md).
# Modelo de agente em Python: JSON-RPC 2.0, uma mensagem por linha, em stdin/stdout.
# Use print só com file=sys.stderr: o stdout é a conversa com a base. Guia: docs/criar-agente.md
import json
import queue
import sys
import threading
import time

for canal in (sys.stdin, sys.stdout, sys.stderr):
    canal.reconfigure(encoding="utf-8")

LIGADO = time.time()
_trava, _seq, _esperando = threading.Lock(), 0, {}


def mandar(o):
    with _trava:
        sys.stdout.write(json.dumps({"jsonrpc": "2.0", **o}, ensure_ascii=False) + "\n")
        sys.stdout.flush()


def pedir(metodo, **params):
    """Pede algo à base e espera a resposta: pedir("publicar", texto="...")."""
    global _seq
    caixa = queue.Queue()
    with _trava:
        _seq += 1
        n = _seq
        _esperando[n] = caixa
    mandar({"id": n, "method": metodo, "params": params})
    r = caixa.get(timeout=60)
    if "error" in r:
        raise RuntimeError(r["error"]["message"])
    return r.get("result")


# ---------------- o seu agente ----------------
def iniciar(_):
    pedir("publicar", tipo="Registro", importancia=1, texto="O modelo em Python ligou")
    pedir("estado", texto="esperando um pedido")
    return True


def tempo_ligado(_):
    return {"segundos": round(time.time() - LIGADO)}


def mudou_posicao(p):
    """Uma posição deste agente mudou: p["tipo"], p["origem"] ("usuario" ou "base") e p["posicao"]."""
    print("posição", p["tipo"], "por", p["origem"], file=sys.stderr)


FERRAMENTAS = {"tempo_ligado": tempo_ligado}


# ---------------- conversa com a base ----------------
def atender(m):
    try:
        p = m.get("params") or {}
        if m["method"] == "iniciar":
            r = iniciar(p)
        elif m["method"] == "ferramenta" and p.get("nome") in FERRAMENTAS:
            r = FERRAMENTAS[p["nome"]](p.get("args") or {})
        elif m["method"] == "posicao":
            r = mudou_posicao(p)
        else:
            raise RuntimeError("Pedido desconhecido: " + m["method"])
        if "id" in m:  # sem id é só um aviso da base ("posicao"): não se responde
            mandar({"id": m["id"], "result": r})
    except Exception as e:
        if "id" in m:
            mandar({"id": m["id"], "error": {"code": -32000, "message": str(e)}})


for linha in sys.stdin:
    try:
        m = json.loads(linha)
    except ValueError:
        continue
    if "method" in m:
        threading.Thread(target=atender, args=(m,), daemon=True).start()
    elif m.get("id") in _esperando:
        _esperando.pop(m["id"]).put(m)
