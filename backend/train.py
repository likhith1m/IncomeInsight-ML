import logging
import sys
from pathlib import Path

# Ensure backend/ is on sys.path when invoked as `python train.py`
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.training_service import train_and_evaluate_all  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


def main() -> None:
    summary = train_and_evaluate_all()
    print(f"Best model: {summary['best_model_name']} ({summary['best_model']})")
    for key, info in summary["models"].items():
        m = info["metrics"]
        c = info["calibration"]
        print(
            f"- {info['name']}: acc={m['accuracy']:.4f}, prec={m['precision']:.4f}, "
            f"rec={m['recall']:.4f}, f1={m['f1_score']:.4f}, roc_auc={m['roc_auc']:.4f}, "
            f"cal_brier={c['calibrated_brier']:.5f}, cal_ece={c['calibrated_ece']:.5f}"
        )


if __name__ == "__main__":
    main()
