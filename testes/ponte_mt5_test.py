# Hydra Node - criado por João Fabrício Moya Alves - Pacaembu, SP, Brasil - 2026. © 2026 João Fabrício Moya Alves. Licença MIT: mantenha este aviso (ver LICENSE e AUTORIA.md).
"""Ponte MT5 contra um MetaTrader5 de mentira. Só biblioteca padrão: python -m unittest testes/ponte_mt5_test.py"""
import importlib.util
import io
import json
import pathlib
import sys
import time
import types
import unittest
from contextlib import redirect_stdout

PONTE = pathlib.Path(__file__).resolve().parent.parent / "agentes" / "ponte-mt5" / "ponte.py"


def simbolo(nome, descricao="", **x):
    d = dict(name=nome, description=descricao, trade_tick_size=0.01, trade_tick_value=0.01, point=0.01,
             trade_contract_size=1.0, currency_profit="BRL", volume_step=100.0)
    d.update(x)
    return types.SimpleNamespace(**d)


def mt5_falso():
    m = types.ModuleType("MetaTrader5")
    for i, n in enumerate(("M1", "M5", "M10", "M15", "M30", "H1", "D1", "W1", "MN1")):
        setattr(m, "TIMEFRAME_" + n, i)
    m.ACCOUNT_TRADE_MODE_DEMO = 0
    m.aberto, m.ligado, m.conectado, m.inicios, m.velas = True, False, True, 0, []
    m.lista = [simbolo("PETR4", "PETROBRAS PN"), simbolo("PETR3", "PETROBRAS ON"), simbolo("VALE3", "VALE ON")]

    def initialize():
        m.inicios += 1
        m.ligado = m.aberto
        return m.ligado

    def symbols_get(group=None):
        return tuple(s for s in m.lista if not group or group.strip("*") in s.name)

    m.initialize = initialize
    m.last_error = lambda: (-10003, "IPC initialize failed")
    m.terminal_info = lambda: types.SimpleNamespace(connected=m.conectado) if m.ligado and m.aberto else None
    m.account_info = lambda: types.SimpleNamespace(trade_mode=0, company="Corretora", currency="BRL")
    m.symbol_select = lambda s, v: any(x.name == s for x in m.lista)
    m.symbols_get = symbols_get
    m.symbol_info_tick = lambda s: types.SimpleNamespace(time=int(time.time()) - 3 * 3600)
    m.copy_rates_from_pos = lambda s, tf, de, n: m.velas[-n:]
    return m


def abrir(falso):
    """Carrega a ponte com o MT5 dado (None: pacote não instalado)."""
    antes = sys.modules.get("MetaTrader5")
    sys.modules["MetaTrader5"] = falso
    try:
        spec = importlib.util.spec_from_file_location("ponte", PONTE)
        p = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(p)
        return p
    finally:
        if antes is None:
            del sys.modules["MetaTrader5"]
        else:
            sys.modules["MetaTrader5"] = antes


def pedir(ponte, metodo, params=None, **x):
    saida = io.StringIO()
    with redirect_stdout(saida):
        ponte.tratar(json.dumps({"jsonrpc": "2.0", "id": 1, "method": metodo, "params": params or {}, **x}))
    return [json.loads(linha) for linha in saida.getvalue().splitlines()]


class Ponte(unittest.TestCase):
    def test_liga_sem_o_pacote_e_explica_o_que_falta(self):
        p = abrir(None)
        r, aviso = pedir(p, "iniciar")
        self.assertTrue(r["result"])
        self.assertIn("pip install MetaTrader5", aviso["params"]["texto"])
        self.assertIn("pip install MetaTrader5", pedir(p, "candles", {"simbolo": "PETR4", "tf": "1h"})[0]["error"]["message"])

    def test_liga_com_o_terminal_fechado_e_conecta_quando_ele_abre(self):
        m = mt5_falso()
        m.aberto = False
        m.velas = [{"time": 1700000000 + i * 60, "open": 1, "high": 2, "low": 1, "close": 2, "real_volume": 0, "tick_volume": 3} for i in range(5)]
        p = abrir(m)
        self.assertTrue(pedir(p, "iniciar")[0]["result"])
        self.assertIn("Não encontrei o MetaTrader 5 aberto", pedir(p, "candles", {"simbolo": "PETR4", "tf": "1m"})[0]["error"]["message"])
        m.aberto = True
        self.assertEqual(len(pedir(p, "candles", {"simbolo": "PETR4", "tf": "1m", "n": 3})[0]["result"]), 3)
        m.ligado = False  # o usuário fechou e abriu o terminal de novo
        self.assertEqual(len(pedir(p, "candles", {"simbolo": "PETR4", "tf": "1m", "n": 3})[0]["result"]), 3)

    def test_sem_conexao_com_a_corretora(self):
        m = mt5_falso()
        m.conectado = False
        p = abrir(m)
        self.assertIn("sem conexão com a corretora", pedir(p, "candles", {"simbolo": "PETR4", "tf": "1h"})[0]["error"]["message"])
        s = pedir(p, "ferramenta", {"nome": "situacao"})[0]["result"]
        self.assertFalse(s["conectado"])

    def test_hora_do_servidor_vira_utc(self):
        m = mt5_falso()
        m.velas = [{"time": 1700000000, "open": 1, "high": 2, "low": 1, "close": 2, "real_volume": 0, "tick_volume": 3}] * 1
        r = pedir(abrir(m), "candles", {"simbolo": "PETR4", "tf": "1m"})[0]["result"]
        self.assertEqual(r[0]["t"], (1700000000 + 3 * 3600) * 1000)

    def test_procura_por_codigo_e_por_descricao(self):
        p = abrir(mt5_falso())
        r = pedir(p, "procurar", {"texto": "petr4"})[0]["result"]
        self.assertEqual(r[0], {"simbolo": "PETR4", "nome": "PETROBRAS PN", "tick": 0.01, "valorTick": 0.01, "moeda": "BRL", "unidade": "unidades", "passoQtd": 100.0})
        self.assertEqual([x["simbolo"] for x in pedir(p, "procurar", {"texto": "vale on"})[0]["result"]], ["VALE3"])
        self.assertEqual(pedir(p, "procurar", {"texto": " * "})[0]["result"], [])

    def test_sem_valor_do_tick_usa_o_contrato_ou_fica_de_fora(self):
        m = mt5_falso()
        m.lista = [simbolo("EURUSD", trade_tick_size=0.00001, trade_tick_value=0, trade_contract_size=100000.0, currency_profit="USD", volume_step=0.01),
                   simbolo("EURXXX", trade_tick_size=0, point=0)]
        r = pedir(abrir(m), "procurar", {"texto": "eur"})[0]["result"]
        self.assertEqual([x["simbolo"] for x in r], ["EURUSD"])
        self.assertAlmostEqual(r[0]["valorTick"], 1.0)
        self.assertEqual((r[0]["moeda"], r[0]["unidade"]), ("USD", "lotes"))

    def test_aviso_sem_id_nao_tem_resposta(self):
        saida = io.StringIO()
        with redirect_stdout(saida):
            abrir(mt5_falso()).tratar('{"jsonrpc":"2.0","method":"posicao","params":{}}')
        self.assertEqual(saida.getvalue(), "")


if __name__ == "__main__":
    unittest.main()
