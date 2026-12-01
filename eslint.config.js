// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');
const perfectionist = require('eslint-plugin-perfectionist');
const prettier = require('eslint-config-prettier');

/**
 *
 * @param {string} s string to be interpreted literally within a regexp
 * @returns {string} string suitable for use as a constructor param.
 */
const escapeForRegExp = (s) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

class PerfectionistSortConfig {
  static Create() {
    return new PerfectionistSortConfig();
  }

  // group => elementNamePattern
  #store = new Map();

  /**
   *
   * @param {string} groupName
   * @param {string} pattern
   * @returns
   */
  add(groupName, pattern = `^${escapeForRegExp(groupName)}$`) {
    this.#store.set(groupName, pattern);
    return this;
  }

  /**
   *
   * @returns {{ customGroups: { groupName: string, elementNamePattern: string }[], groups: string[] }}
   */
  build() {
    return {
      customGroups: [...this.#store].map(
        ([groupName, elementNamePattern]) => ({
          groupName,
          elementNamePattern,
        }),
      ),
      groups: [...this.#store.keys()],
    };
  }
}

const sortForRoutes = PerfectionistSortConfig.Create()
  .add('path')
  .add('title')
  .add('canMatch');

const { customGroups, groups } = sortForRoutes.build();

const sortObjectLike = PerfectionistSortConfig.Create()
  .add('this-type', '^type$')
  .add('this-id', '^id$')
  .add('this-kind', '^kind$')
  .add('this-slug', '^slug$')
  .add('this-name', '^name$')
  .add('path')
  .add('title')
  .add('related-type', '.+[Tt]ype$')
  .add('related-id', '.+[Ii]dx?$')
  .add('related-kind', '.+[Kk]ind$')
  .add('related-slug', '.+[Ss]lug$')
  .add('related-name', '.+[Nn]ame$');

const interfacesObjectsTypes = {
  ...sortObjectLike.build(),
  type: 'natural',
};

module.exports = defineConfig([
  {
    ignores: ['dist/**/*'],
  },
  perfectionist.configs['recommended-natural'],
  {
    files: ['**/*.ts', '**/*.mts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
  },
  {
    files: ['**/*.html'],
    extends: [
      angular.configs.templateRecommended,
      angular.configs.templateAccessibility,
    ],
    rules: {},
  },
  prettier,

  {
    rules: {
      curly: 'error',
      'perfectionist/sort-objects': [
        'error',
        interfacesObjectsTypes,
      ],
      'perfectionist/sort-interfaces': [
        'error',
        interfacesObjectsTypes,
      ],
      'perfectionist/sort-object-types': [
        'error',
        interfacesObjectsTypes,
      ],
    },
  },
  // in *.routes.ts files
  // sort-objects puts 'path' first.
  {
    files: ['**/*.routes.ts'],
    rules: {
      'perfectionist/sort-objects': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: '^title$',
              groupName: 'title',
            },
            {
              elementNamePattern: '^path$',
              groupName: 'path',
            },
            {
              elementNamePattern: '^canMatch$',
              groupName: 'canMatch',
            },
          ],
          groups: ['title', 'path', 'canMatch'],
        },
      ],
    },
  },
  // type-only files (no declarations)
  {
    files: ['**/*.types.ts', '**/types.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'VariableDeclaration',
          message: 'No type aliases in type-only files',
        },
      ],
    },
  },
  // value-only files (no types)
  {
    files: ['**/constants.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Program > ExportNamedDeclaration:not([declaration.type="VariableDeclaration"])',
          message: 'No types in value-only files',
        },
      ],
    },
  },
]);
