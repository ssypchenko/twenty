import { UseGuards } from '@nestjs/common';
import {
  Field,
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { Test } from '@nestjs/testing';
import GraphQLJSON from 'graphql-type-json';
import { PermissionFlagType } from 'twenty-shared/constants';

import { PermaventUserAuditResolver } from 'src/engine/core-modules/permavent-user-audit/permavent-user-audit.resolver';
import { AccessPolicyGuard } from 'src/engine/guards/access-policy.guard';

@ObjectType()
class CanonicalJsonScalarTestDTO {
  @Field(() => GraphQLJSON)
  value: Record<string, unknown>;
}

@Resolver()
@UseGuards(
  AccessPolicyGuard({
    authPrincipals: {
      userSession: {
        standard: true,
        impersonated: false,
        playground: false,
        workspaceAgnostic: false,
      },
      apiKey: false,
      oauthClient: false,
      application: false,
    },
    requiredPermissionFlags: [PermissionFlagType.SECURITY],
  }),
)
class CanonicalJsonScalarTestResolver {
  @Query(() => CanonicalJsonScalarTestDTO)
  canonicalJsonScalarTest(): CanonicalJsonScalarTestDTO {
    return { value: {} };
  }
}

describe('PermaventUserAuditResolver GraphQL metadata', () => {
  it('builds alongside the canonical Twenty JSON scalar', async () => {
    const module = await Test.createTestingModule({
      imports: [GraphQLSchemaBuilderModule],
    }).compile();

    const schemaFactory = module.get(GraphQLSchemaFactory);

    await expect(
      schemaFactory.create([
        PermaventUserAuditResolver,
        CanonicalJsonScalarTestResolver,
      ]),
    ).resolves.toBeDefined();
  });
});
