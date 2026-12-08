import { tmpdir } from "node:os";

// окружение e2e-джесета: своя временная база и выключенная amoCRM — живой CRM тесты не трогают
process.env.KP_DB_PATH = `/tmp/kp-jest-${Date.now()}-${process.pid}.sqlite`;
process.env.KP_AMOCRM_ENABLED = "0";
// .env в репозитории принадлежит боевому экземпляру (путь базы и токен CRM):
// уходим из каталога проекта, чтобы ConfigModule не подхватил боевые настройки
process.chdir(tmpdir());
