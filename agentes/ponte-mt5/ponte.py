# Hidra - Ponte MT5: entrega candles do MetaTrader 5 à base, por JSON-RPC (uma mensagem por linha).
# Só usa funções de leitura. Preparar: instale o Python 3 e rode  python -m pip install MetaTrader5
import calendar
import json
import sys
import time

for canal in (sys.stdin, sys.stdout, sys.stderr):
    canal.reconfigure(encoding="utf-8")

try:
    import MetaTrader5 as mt5
except ImportError:
    sys.stderr.write("Falta o pacote MetaTrader5: rode python -m pip install MetaTrader5\n")
    sys.exit(1)

TEMPOS = {
    "1m": mt5.TIMEFRAME_M1, "5m": mt5.TIMEFRAME_M5, "10m": mt5.TIMEFRAME_M10, "15m": mt5.TIMEFRAME_M15,
    "30m": mt5.TIMEFRAME_M30, "1h": mt5.TIMEFRAME_H1, "1D": mt5.TIMEFRAME_D1, "1S": mt5.TIMEFRAME_W1, "1M": mt5.TIMEFRAME_MN1,
}
JUNTA = {"5h": ("1h", 5), "3M": ("1M", 3), "1A": ("1M", 12)}
fuso = None  # segundos que o relógio do servidor está à frente do UTC


def conectar():
    # sem login nem senha: usa o terminal que o usuário já abriu
    if mt5.terminal_info() is None and not mt5.initialize():
        raise RuntimeError("Não encontrei o MetaTrader 5 aberto e logado.")


def descobrir_fuso(simbolo):
    """O MT5 devolve a hora do servidor como se fosse UTC. Compara um preço recém-chegado com o relógio daqui."""
    global fuso
    tick = mt5.symbol_info_tick(simbolo)
    if tick is not None and tick.time:
        dif = tick.time - time.time()
        arredondado = round(dif / 1800) * 1800
        if abs(dif - arredondado) < 90 and abs(arredondado) <= 14 * 3600:
            fuso = arredondado
    return fuso if fuso is not None else -3 * 3600  # mercado fechado: horário de Brasília, usado na B3


def inicio(t, tf):
    if tf == "5h":
        return t - t % (5 * 3600)
    g = time.gmtime(t)
    mes = (g.tm_mon - 1) // 3 * 3 + 1 if tf == "3M" else 1
    return calendar.timegm((g.tm_year, mes, 1, 0, 0, 0))


def candles(p):
    conectar()
    simbolo, tf, n = str(p["simbolo"]), str(p["tf"]), max(2, min(1000, int(p.get("n", 300))))
    base, vezes = JUNTA.get(tf, (tf, 1))
    if base not in TEMPOS:
        raise RuntimeError("Tempo gráfico sem suporte: " + tf)
    if not mt5.symbol_select(simbolo, True):
        raise RuntimeError("Sua corretora não tem o ativo " + simbolo + ".")
    velas = mt5.copy_rates_from_pos(simbolo, TEMPOS[base], 0, n * vezes)
    if velas is None or len(velas) == 0:
        raise RuntimeError("O MetaTrader 5 não devolveu candles de " + simbolo + ".")
    # em velas de dia ou mais, a data é o que importa: não desloca
    desloca = 0 if base in ("1D", "1S", "1M") else descobrir_fuso(simbolo)
    saida = []
    for v in velas:
        t = int(v["time"]) - desloca
        if vezes > 1:
            t = inicio(t, tf)
        c = {"t": t * 1000, "o": float(v["open"]), "h": float(v["high"]), "l": float(v["low"]),
             "c": float(v["close"]), "v": float(v["real_volume"] or v["tick_volume"])}
        if saida and saida[-1]["t"] == c["t"]:
            u = saida[-1]
            u["h"], u["l"], u["c"], u["v"] = max(u["h"], c["h"]), min(u["l"], c["l"]), c["c"], u["v"] + c["v"]
        else:
            saida.append(c)
    return saida[-n:]


def situacao():
    conectar()
    terminal, conta = mt5.terminal_info(), mt5.account_info()
    return {
        "terminal_aberto": True,
        "conectado": bool(terminal and terminal.connected),
        "conta_demo": bool(conta and conta.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO),
        "corretora": conta.company if conta else None,
    }


def atender(metodo, p):
    if metodo == "iniciar":
        conectar()
        return True
    if metodo == "candles":
        return candles(p)
    if metodo == "ferramenta" and p.get("nome") == "situacao":
        return situacao()
    raise RuntimeError("Pedido desconhecido: " + str(metodo))


def mandar(o):
    sys.stdout.write(json.dumps({"jsonrpc": "2.0", **o}, ensure_ascii=False) + "\n")
    sys.stdout.flush()


for linha in sys.stdin:
    try:
        m = json.loads(linha)
    except ValueError:
        continue
    if "method" not in m:
        continue
    try:
        mandar({"id": m.get("id"), "result": atender(m["method"], m.get("params") or {})})
        if m["method"] == "iniciar":
            mandar({"method": "estado", "params": {"texto": "entregando candles do MetaTrader 5"}})
    except Exception as e:  # um pedido com erro não derruba a ponte
        mandar({"id": m.get("id"), "error": {"code": -32000, "message": str(e)}})
