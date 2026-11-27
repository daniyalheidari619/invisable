"""Run OSNMAlib (EUPL-1.2, github.com/Algafix/OSNMA) on a recording and write a JSON summary to --out.

Usage: python tools/osnma_check.py <file> --out result.json [--format android|sbf] [--chipset broadcom|mediatek] [--keys DIR]
DIR holds OSNMA_MerkleTree.xml and OSNMA_PublicKey*.xml from the European GNSS Service Centre (gsc-europa.eu).
"""
import argparse, json, os, shutil, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('OSNMALIB_PATH', HERE / 'osnmalib'))))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('file')
    ap.add_argument('--out', required=True)
    ap.add_argument('--format', default='android')
    ap.add_argument('--chipset', default='broadcom')
    ap.add_argument('--keys', default=str(HERE / 'osnmalib' / 'custom_run'))
    ap.add_argument('--pubkey', default='OSNMA_PublicKey_2.xml')
    a = ap.parse_args()

    from osnma.receiver.receiver import OSNMAReceiver
    work = Path(tempfile.mkdtemp(prefix='osnma_'))
    for f in Path(a.keys).glob('OSNMA_*.xml'):
        shutil.copy(f, work)
    if a.format == 'sbf':
        from osnma.input_formats.input_sbf import SBF
        source = SBF(a.file)
    else:
        from osnma.input_formats.input_misc import AndroidGNSSLog
        source = AndroidGNSSLog(a.file, a.chipset)
    cfg = {'exec_path': str(work), 'logs_path': str(work), 'merkle_name': 'OSNMA_MerkleTree.xml',
           'pubk_name': a.pubkey if (work / a.pubkey).exists() else '', 'kroot_name': '', 'TS': 30,
           'do_mack_partial_extraction': True, 'do_tesla_key_regen': True, 'do_reed_solomon_recovery': True,
           'do_cop_link_optimization': False, 'do_dual_frequency': False, 'stop_at_faf': False}
    receiver = OSNMAReceiver(source, cfg)
    receiver.start()

    state = receiver.receiver_state
    auth = list(state.nav_data_structure.authenticated_data_dict.values())
    summary = {
        'osnma_present': state.nma_status is not None,
        'nma_status': state.nma_status.name if state.nma_status else None,
        'chain_status': state.chain_status.name if state.chain_status else None,
        'authenticated_satellites': sorted({int(d.prn_d) for d in auth}),
        'ephemeris_authenticated': sorted({int(d.prn_d) for d in auth if int(d.adkd) == 0}),
    }
    Path(a.out).write_text(json.dumps(summary))
    shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
