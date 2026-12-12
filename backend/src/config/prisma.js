const { PrismaClient } = require('@prisma/client');

let prismaInstance = null;

function getPrisma() {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient();
  }
  return prismaInstance;
}

function setPrisma(customClient) {
  prismaInstance = customClient;
}

module.exports = {
  get prisma() {
    return getPrisma();
  },
  getPrisma,
  setPrisma,
};
