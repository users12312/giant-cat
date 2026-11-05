# 모델 고르기: 환경 변수 CAT=king 이면 왕냥, 아니면 청년냥 (rig_def_adult / rig_def_king)
import os
if os.environ.get('CAT') == 'king':
    from rig_def_king import *  # noqa
    from rig_def_king import mid_x  # noqa
else:
    from rig_def_adult import *  # noqa
    from rig_def_adult import mid_x  # noqa
