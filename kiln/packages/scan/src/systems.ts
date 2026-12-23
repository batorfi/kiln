// r43 T026 (research.md R5): data stores and systems outside the code, told from the client packages that the code imports and from compose files. Never guessed from a name in the code.
export type SystemKind = "store" | "system";
/** Package or import name → what it talks to. Matched whole. */
const KNOWN: [RegExp, string, SystemKind][] = [
  [/^(pg|pg-promise|postgres|psycopg2?(-binary)?|asyncpg|pg8000|(tokio_)?postgres|Npgsql(\..+)?|github\.com\/lib\/pq|github\.com\/jackc\/pgx(\/.*)?)$/, "PostgreSQL", "store"],
  [/^(mysql2?|pymysql|MySQLdb|mysqlclient|aiomysql|MySqlConnector|MySql\.Data(\..+)?|github\.com\/go-sql-driver\/mysql)$/, "MySQL", "store"],
  [/^(node:sqlite|sqlite3|better-sqlite3|aiosqlite|rusqlite|Microsoft\.Data\.Sqlite|github\.com\/mattn\/go-sqlite3|modernc\.org\/sqlite)$/, "SQLite", "store"],
  [/^(mssql|pyodbc|pymssql|tiberius|(Microsoft|System)\.Data\.SqlClient|github\.com\/(microsoft|denisenkom)\/go-mssqldb)$/, "SQL Server", "store"],
  [/^(mongodb|mongoose|pymongo|motor|MongoDB\.Driver(\..+)?|go\.mongodb\.org\/mongo-driver(\/.*)?)$/, "MongoDB", "store"],
  [/^(redis|ioredis|aioredis|StackExchange\.Redis|github\.com\/(redis|go-redis)\/.*)$/, "Redis", "store"],
  [/^(@elastic\/elasticsearch|elasticsearch|Elastic\.Clients\.Elasticsearch|Nest|github\.com\/elastic\/go-elasticsearch(\/.*)?)$/, "Elasticsearch", "store"],
  [/^(cassandra-driver|cassandra|scylla|github\.com\/gocql\/gocql)$/, "Cassandra", "store"],
  [/^(kafkajs|kafka|confluent_kafka|aiokafka|rdkafka|Confluent\.Kafka(\..+)?|github\.com\/(segmentio\/kafka-go|IBM\/sarama|Shopify\/sarama|confluentinc\/.*))$/, "Kafka", "system"],
  [/^(amqplib|pika|aio_pika|lapin|RabbitMQ\.Client(\..+)?|github\.com\/(rabbitmq|streadway)\/.*)$/, "RabbitMQ", "system"],
  [/^(aws-sdk|boto3|botocore|aioboto3|aws_config|Amazon\..+|github\.com\/aws\/aws-sdk-go.*)$|^@aws-sdk\/.*$|^aws_sdk_\w+$/, "AWS", "system"],
  [/^(@google-cloud\/.*|cloud\.google\.com\/go.*|Google\.Cloud\..+)$/, "Google Cloud", "system"],
  [/^(@azure\/.*|azure|Azure\..+|github\.com\/Azure\/.*)$/, "Azure", "system"],
  [/^(stripe|async_stripe|Stripe(\..+)?|@stripe\/.*|github\.com\/stripe\/.*)$/, "Stripe", "system"],
  [/^(@sendgrid\/.*|sendgrid|SendGrid(\..+)?|github\.com\/sendgrid\/.*)$/, "SendGrid", "system"],
  [/^(nodemailer|smtplib|aiosmtplib|lettre|MailKit(\..+)?|net\/smtp|System\.Net\.Mail)$/, "Mail server", "system"],
  [/^(twilio|Twilio(\..+)?|github\.com\/twilio\/.*)$/, "Twilio", "system"],
  [/^(openai|@openai\/.*|OpenAI(\..+)?)$/, "OpenAI", "system"],
  [/^(anthropic|@anthropic-ai\/.*|Anthropic(\..+)?|github\.com\/anthropics\/.*)$/, "Anthropic", "system"],
  [/^(@sentry\/.*|sentry_sdk|sentry|Sentry(\..+)?|github\.com\/getsentry\/.*)$/, "Sentry", "system"],
  // A layer that hides which database is behind it. The page says so.
  [/^(sqlalchemy|django\.db|typeorm|@?prisma(\/client)?|@prisma\/client|sequelize|knex|drizzle-orm|sqlx|diesel|sea_orm|Microsoft\.EntityFrameworkCore(\..+)?|Dapper|gorm\.io\/.*|database\/sql|peewee|tortoise)$/, "A database", "store"],
];
const IMAGES: [RegExp, string, SystemKind][] = [
  [/postgres|postgis|timescale/, "PostgreSQL", "store"], [/mysql|mariadb/, "MySQL", "store"], [/mssql/, "SQL Server", "store"], [/mongo/, "MongoDB", "store"], [/redis|valkey/, "Redis", "store"], [/elasticsearch|opensearch/, "Elasticsearch", "store"],
  [/kafka|redpanda/, "Kafka", "system"], [/rabbitmq/, "RabbitMQ", "system"], [/minio|localstack/, "AWS", "system"],
];
export interface ExternalUse { module: string; name: string; file: string; line: number }
export interface Service { image: string; file: string; line: number }
export interface System {
  name: string;
  kind: SystemKind;
  usedBy: ExternalUse[];
  services: Service[];
}

export const isKnownSystem = (name: string): boolean => KNOWN.some(([re]) => re.test(name));
export function servicesIn(file: string, text: string): Service[] {
  return text.split("\n").flatMap((l, i) => { const image = /^\s*image:\s*["']?([^\s"'#]+)/.exec(l)?.[1]; return image ? [{ image, file, line: i + 1 }] : []; });
}
export function systemsOf(uses: ExternalUse[], services: Service[]): System[] {
  const out = new Map<string, System>();
  const get = (name: string, kind: SystemKind): System => { const s = out.get(name) ?? { name, kind, usedBy: [], services: [] }; out.set(name, s); return s; };
  for (const u of uses) { const k = KNOWN.find(([re]) => re.test(u.name)); if (k) { const s = get(k[1], k[2]); if (!s.usedBy.some((o) => o.module === u.module)) s.usedBy.push(u); } }
  for (const v of services) { const base = v.image.split("/").at(-1)!.split(":")[0], k = IMAGES.find(([re]) => re.test(base)); if (k) get(k[1], k[2]).services.push(v); }
  return [...out.values()].sort((a, b) => (a.kind < b.kind ? 1 : a.kind > b.kind ? -1 : a.name < b.name ? -1 : 1));
}
