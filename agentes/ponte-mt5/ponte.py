# Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md).
# Hydra Node - Ponte MT5: entrega candles do MetaTrader 5 à base, por JSON-RPC (uma mensagem por linha).
# Só usa funções de leitura. Preparar: instale o Python 3 e rode  python -m pip install MetaTrader5
import calendar
import json
import sys
import time

try:
    import MetaTrader5 as mt5
except ImportError:
    mt5 = None  # a ponte liga mesmo assim e explica o que falta em cada pedido

NOMES = {"1m": "M1", "5m": "M5", "10m": "M10", "15m": "M15", "30m": "M30", "1h": "H1", "1D": "D1", "1S": "W1", "1M": "MN1"}
JUNTA = {"5h": ("1h", 5), "3M": ("1M", 3), "1A": ("1M", 12)}
fuso = None  # segundos que o relógio do servidor está à frente do UTC


def conectar():
    """Chamada em todo pedido: o usuário pode abrir, fechar ou trocar a conta do terminal a qualquer momento."""
    if mt5 is None:
        raise RuntimeError("Falta o pacote MetaTrader5. Rode: python -m pip install MetaTrader5 e reative a ponte.")
    terminal = mt5.terminal_info()
    if terminal is None:
        # sem login nem senha: usa o terminal que o usuário já abriu
        if not mt5.initialize():
            detalhe = mt5.last_error()
            raise RuntimeError("Não encontrei o MetaTrader 5 aberto. Abra o programa, entre na sua conta e tente de novo." +
                               (" (" + str(detalhe[1]) + ")" if detalhe and len(detalhe) > 1 else ""))
        terminal = mt5.terminal_info()
    if terminal is None:
        raise RuntimeError("O MetaTrader 5 abriu, mas não respondeu. Tente de novo em instantes.")
    if not terminal.connected:
        raise RuntimeError("O MetaTrader 5 está aberto, mas sem conexão com a corretora. Confira o login e a internet.")
    return terminal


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
    simbolo, tf, n = str(p["simbolo"]), str(p["tf"]), max(2, min(1000, int(p.get("n", 300))))
    base, vezes = JUNTA.get(tf, (tf, 1))
    if base not in NOMES:
        raise RuntimeError("Tempo gráfico sem suporte: " + tf)
    conectar()
    if not mt5.symbol_select(simbolo, True):
        raise RuntimeError("Sua corretora não tem o ativo " + simbolo + ".")
    velas = mt5.copy_rates_from_pos(simbolo, getattr(mt5, "TIMEFRAME_" + NOMES[base]), 0, n * vezes)
    if velas is None or len(velas) == 0:
        raise RuntimeError("O MetaTrader 5 ainda não tem candles de " + simbolo + ". Abra o gráfico dele no terminal ou tente de novo em instantes.")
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


def especificacao(s, moeda_conta):
    """Um símbolo do MT5 no formato da base, ou None se faltar o valor do tick. A quantidade é o volume do terminal."""
    tick = float(s.trade_tick_size or s.point or 0)
    valor, moeda = float(s.trade_tick_value or 0), moeda_conta or s.currency_profit
    if valor <= 0:  # o terminal só calcula o valor do tick depois de receber preço: usa o tamanho do contrato
        valor, moeda = tick * float(s.trade_contract_size or 0), s.currency_profit
    if tick <= 0 or valor <= 0:
        return None
    contrato = float(s.trade_contract_size or 0)
    return {"simbolo": s.name, "nome": " ".join((s.description or s.name).split())[:60], "tick": tick, "valorTick": valor,
            "moeda": moeda or "BRL", "unidade": "unidades" if contrato == 1 else "lotes", "passoQtd": float(s.volume_step or 1)}


def procurar(p):
    conectar()
    texto = "".join(c for c in str(p.get("texto", "")) if c.isalnum() or c in " $#._-").strip().lower()
    n = max(1, min(30, int(p.get("n", 30))))
    if not texto:
        return []
    # a corretora pode ter dezenas de milhares de símbolos: quase todos saem no filtro do próprio terminal
    achados = list(mt5.symbols_get(group="*" + texto.upper() + "*") or ())
    if len(achados) < n:
        nomes = {s.name for s in achados}
        achados += [s for s in (mt5.symbols_get() or ()) if s.name not in nomes and (texto in s.name.lower() or texto in (s.description or "").lower())]
    achados.sort(key=lambda s: (s.name.lower() != texto, not s.name.lower().startswith(texto), len(s.name), s.name))
    conta = mt5.account_info()
    saida = []
    for s in achados:
        e = especificacao(s, conta.currency if conta else None)
        if e:
            saida.append(e)
        if len(saida) == n:
            break
    return saida


def situacao():
    try:
        conectar()
    except RuntimeError as e:
        return {"conectado": False, "motivo": str(e)}
    conta = mt5.account_info()
    return {
        "conectado": True,
        "conta_demo": bool(conta and conta.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO),
        "corretora": conta.company if conta else None,
    }


def atender(metodo, p):
    if metodo == "iniciar":
        return True  # sempre liga: o terminal pode ser aberto depois
    if metodo == "candles":
        return candles(p)
    if metodo == "procurar":
        return procurar(p)
    if metodo == "ferramenta" and p.get("nome") == "situacao":
        return situacao()
    raise RuntimeError("Pedido desconhecido: " + str(metodo))


def mandar(o):
    sys.stdout.write(json.dumps({"jsonrpc": "2.0", **o}, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def tratar(linha):
    """Uma linha da base. Um pedido com erro não derruba a ponte."""
    try:
        m = json.loads(linha)
    except ValueError:
        return
    if not isinstance(m, dict) or "method" not in m:
        return
    try:
        resposta = {"result": atender(m["method"], m.get("params") or {})}
    except Exception as e:
        resposta = {"error": {"code": -32000, "message": str(e) or type(e).__name__}}
    if "id" in m:  # sem id é um aviso: não se responde
        mandar({"id": m["id"], **resposta})
    if m["method"] == "iniciar":
        s = situacao()
        mandar({"method": "estado", "params": {"texto": "entregando candles do MetaTrader 5" if s["conectado"] else s["motivo"][:80]}})


def main():
    for canal in (sys.stdin, sys.stdout, sys.stderr):
        canal.reconfigure(encoding="utf-8")
    for linha in sys.stdin:
        tratar(linha)


if __name__ == "__main__":
    main()
